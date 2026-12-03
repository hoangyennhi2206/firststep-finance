FROM node:24-alpine
WORKDIR /app
COPY package.json server.mjs ./
COPY lib ./lib
COPY public ./public
ENV NODE_ENV=production HOST=0.0.0.0 PORT=4173
RUN chown -R node:node /app
USER node
EXPOSE 4173
CMD ["node", "server.mjs"]
