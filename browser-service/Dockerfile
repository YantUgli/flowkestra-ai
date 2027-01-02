FROM node:22-bookworm-slim

ENV NODE_ENV=production \
    PLAYWRIGHT_BROWSERS_PATH=/opt/chrome \
    HOST=0.0.0.0 \
    PORT=8080

WORKDIR /app
COPY package.json package-lock.json ./

# Versi Chrome mengikuti playwright-core di package-lock.json.
RUN npm ci --omit=dev \
  && npx playwright-core install --with-deps chromium-headless-shell \
  && rm -rf /var/lib/apt/lists/* /root/.npm

COPY src ./src

USER node
EXPOSE 8080
CMD ["node", "src/main.js"]
