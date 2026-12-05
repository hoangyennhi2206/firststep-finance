"""Read the publisher PDF. Fail closed if its chart layout or methodology changes.

Tesseract reads each rate cell twice (PSM 6 and 11); both readings, labels,
two-decimal percentages and confidence checks must agree. No OCR correction
or inference of missing numbers is permitted. Only aggregate report data exits.
"""
import csv
import io
import json
import os
import re
import subprocess
import sys
import tempfile
from pathlib import Path
from PIL import Image, ImageOps
from pypdf import PdfReader


def require(condition, message):
    if not condition:
        raise ValueError(message)


def ocr(image, mode):
    with tempfile.TemporaryDirectory() as directory:
        target = Path(directory) / 'chart.png'
        image = image.convert('RGB')
        image = image.resize((image.width * 3, image.height * 3), Image.Resampling.LANCZOS)
        ImageOps.expand(image, border=30, fill='white').save(target)
        command = json.loads(os.environ['EXPERIAN_OCR_COMMAND']) if 'EXPERIAN_OCR_COMMAND' in os.environ else ['node', str(Path(__file__).with_name('experian-ocr.mjs'))]
        result = subprocess.run(command + [str(target), 'stdout', '-l', 'eng', '--psm', str(mode), 'tsv'], capture_output=True, text=True, encoding='utf-8', check=True, timeout=30)
        words = [row for row in csv.DictReader(io.StringIO(result.stdout), delimiter='\t') if row['level'] == '5' and row['text'].strip()]
        return ' '.join(row['text'] for row in words), words


def rate_cell(image, label=None, year=None):
    readings = []
    for mode in [6, 11]:
        text, words = ocr(image, mode)
        if label:
            require(re.search(r'\b' + label + r'\b', text, re.I), 'Risk-segment label missing')
            if label == 'Prime':
                require(not re.search(r'\b(?:Near|Super)\s+Prime\b', text, re.I), 'Ambiguous prime label')
            if label == 'Subprime':
                require(not re.search(r'\bDeep\s+Subprime\b', text, re.I), 'Ambiguous subprime label')
        if year:
            require(re.search(r'\b' + str(year) + r'\b', text), 'Year label missing')
        rates = [row for row in words if '%' in row['text']]
        require(len(rates) == 1 and re.fullmatch(r'\d{1,2}\.\d{2}%', rates[0]['text']), 'Ambiguous rate cell')
        require(float(rates[0]['conf']) >= 80, 'Low-confidence rate cell')
        readings.append(float(rates[0]['text'][:-1]))
    require(readings[0] == readings[1], 'Independent chart readings disagree')
    return readings[0]


def largest_image(page):
    images = list(page.images)
    require(images, 'Chart image missing')
    return max(images, key=lambda item: item.image.width * item.image.height).image.convert('RGB')


def extract(filename):
    reader = PdfReader(filename)
    require(not reader.is_encrypted and 30 <= len(reader.pages) <= 150, 'Unsupported PDF')
    texts = [p.extract_text() or '' for p in reader.pages]
    periods = set(re.findall(r'\bQ[1-4] 20\d{2}\b', texts[0]))
    require(len(periods) == 1 and 'State of the Automotive' in texts[0] and 'Finance Market' in texts[0], 'Report identity missing')
    period = periods.pop()
    year = int(period[-4:])
    score_pages = [i for i, text in enumerate(texts) if 'Risk Tiers' in text and re.search(r'VantageScore.{0,8}4\.0', text, re.S)]
    require(len(score_pages) == 1, 'Score methodology changed')
    score_page = score_pages[0]
    ranges = [('Super prime', '781', '850'), ('Prime', '661', '780'), ('Nonprime', '601', '660'), ('Subprime', '501', '600'), ('Deep subprime', '300', '500')]
    for mode in [6, 11]:
        text, words = ocr(largest_image(reader.pages[score_page]), mode)
        for label, low, high in ranges:
            anchors = [row for row in words if re.match(r'^' + low + r'(?!\d)', row['text'])]
            require(len(anchors) == 1, 'Score lower bound missing: ' + low + '; recognized table: ' + text)
            anchor = anchors[0]
            row_text = ' '.join(row['text'] for row in sorted(words, key=lambda row: int(row['left'])) if abs(int(row['top']) - int(anchor['top'])) < max(12, int(anchor['height'])))
            require(re.search(r'\b' + label + r'\s+' + low + r'\s*[-–—]+\s*' + high + r'\b', row_text, re.I), 'Score-group ranges changed')
    tier_candidates = [i for i, text in enumerate(texts) if re.search(r'rates?', text, re.I) and re.search(r'segments', text, re.I)]
    tier_results = []
    labels = ['Deep Subprime', 'Subprime', 'Near Prime', 'Prime', 'Super Prime']
    for index in tier_candidates:
        try:
            image = largest_image(reader.pages[index]); w, h = image.size
            require(2.3 < w/h < 2.9 and period in texts[index], 'Tier chart layout changed')
            header, _ = ocr(image.crop((0, 0, w, round(h*.10))), 6)
            require('Average loan rate' in header, 'Average rate heading missing')
            values = []
            for n in range(10):
                cell = image.crop((round(n*w/10), 0, round((n+1)*w/10), round(h*.49)))
                # Prime cannot accidentally match Subprime because of word boundaries.
                values.append(rate_cell(cell, label=labels[n % 5]))
                if n in [2, 7]:
                    cell_text, _ = ocr(cell, 6)
                    require(re.search(r'\b' + ('New' if n == 2 else 'Used') + r'\b', cell_text), 'Series label changed')
            tier_results.append((index, values))
        except (ValueError, subprocess.SubprocessError):
            continue
    require(len(tier_results) == 1, 'Tier rate chart could not be validated uniquely')
    tier_page, values = tier_results[0]
    overall_candidates = [i for i, text in enumerate(texts) if re.search(r'loan amounts?', text, re.I) and 'payments' in text.lower() and 'terms' in text.lower()]
    overall_results = []
    for index in overall_candidates:
        try:
            image = largest_image(reader.pages[index]); w, h = image.size
            require(2.3 < w/h < 2.9 and period in texts[index], 'Overall chart layout changed')
            chart = image.crop((0, round(h*.5), round(w*.5), h)); cw, ch = chart.size
            header, _ = ocr(chart.crop((0, 0, cw, round(ch*.25))), 6)
            require('Average loan rate' in header and 'New' in header and 'Used' in header, 'Overall series missing')
            rates = [rate_cell(chart.crop((round(n*cw/6), 0, round((n+1)*cw/6), ch)), year=year) for n in [2, 5]]
            overall_results.append((index, rates))
        except (ValueError, subprocess.SubprocessError) as error:
            print('Overall chart validation, page', index+1, str(error), file=sys.stderr)
            continue
    require(len(overall_results) == 1, 'Overall rates could not be validated uniquely')
    overall_page, averages = overall_results[0]
    keys = ['lower', 'rebuilding', 'fair', 'good', 'excellent']
    score_labels = {'excellent':'781–850', 'good':'661–780', 'fair':'601–660', 'rebuilding':'501–600', 'lower':'300–500'}
    return {'period':period, 'scoreModel':'VantageScore 4.0', 'pages':{'tiers':tier_page+1, 'average':overall_page+1, 'scoreGroups':score_page+1}, 'average':{'new':averages[0], 'used':averages[1]}, 'tiers':{key:{'label':score_labels[key], 'new':values[n], 'used':values[n+5]} for n, key in enumerate(keys)}}


if __name__ == '__main__':
    print(json.dumps(extract(sys.argv[1]), ensure_ascii=True))
