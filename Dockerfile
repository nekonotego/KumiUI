# KumiUI page check as a web service: upload a page, get the report and a fixed copy.
#   docker build -t kumiui .
#   docker run -p 8787:8787 -e KUMI_ACCESS_TOKEN=change-me kumiui
# The container listens on all interfaces, so the access token is required (the server refuses without one).
FROM mcr.microsoft.com/playwright/python:v1.55.0-noble
RUN apt-get update && apt-get install -y --no-install-recommends curl ca-certificates \
 && curl -fsSL https://deb.nodesource.com/setup_22.x | bash - && apt-get install -y --no-install-recommends nodejs \
 && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build
# run as the unprivileged user that ships with the image
USER pwuser
ENV KUMI_HOST=0.0.0.0 PORT=8787 KUMI_DB=/tmp/kumi.db
EXPOSE 8787
CMD ["npx", "tsx", "server/node.ts"]
