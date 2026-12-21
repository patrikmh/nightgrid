# NIGHTGRID

Privat Tesla-dashboard för webbläsaren i en Model Y. Fas 1 kör hela gränssnittet mot en simulator.

## Lokalt

```bash
python3 -m venv .venv
. .venv/bin/activate
pip install -r backend/requirements.txt
cd frontend && npm install && npm run build && cd ..
VEHICLE_SOURCE=sim uvicorn backend.app.main:app --host 0.0.0.0 --port 8000
```

Öppna `http://localhost:8000`. `/probe` visar skärmmått utan bildata.

## Render

Bygg Docker-imagen i `Dockerfile`. Tjänsten lyssnar på `0.0.0.0:$PORT`. Hälsokontroll: `/healthz`. Fas 1 kör `VEHICLE_SOURCE=sim`.
