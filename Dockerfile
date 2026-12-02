FROM node:22-alpine

WORKDIR /app

COPY package.json package-lock.json ./
COPY packages/shared/package.json packages/shared/
COPY apps/api/package.json apps/api/
COPY apps/email-service/package.json apps/email-service/
COPY apps/web/package.json apps/web/

RUN npm ci

COPY . .

RUN npm run build --workspace=@gcs/web

ENV APP_ENV=production
ENV APP_TIMEZONE=Asia/Kolkata
ENV PORT=8787

EXPOSE 8787

CMD ["npm", "start"]
