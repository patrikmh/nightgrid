FROM node:22-bookworm AS frontend
WORKDIR /app/frontend
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

FROM python:3.12-slim
WORKDIR /app
COPY backend/requirements.txt backend/requirements.txt
RUN pip install --no-cache-dir -r backend/requirements.txt
COPY backend backend
COPY --from=frontend /app/frontend/dist frontend/dist
ENV VEHICLE_SOURCE=sim
ENV COMMANDS_ENABLED=false
CMD uvicorn backend.app.main:app --host 0.0.0.0 --port ${PORT:-8000}
