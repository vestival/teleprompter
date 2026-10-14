FROM node:22-alpine
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts
COPY bin ./bin
COPY src ./src
COPY ui ./ui
# State and scripts live on the volume mounted at /data.
ENV TELEPROMPTER_HOME=/data TELEPROMPTER_SCRIPT_DIRS=/data/scripts TELEPROMPTER_HOST=0.0.0.0 TELEPROMPTER_PORT=8765
USER node
EXPOSE 8765
CMD ["node", "src/server.js"]
