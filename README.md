# NIGHTGRID

Privat Tesla-dashboard för webbläsaren i en Model Y. Simulatorn är kvar. Fas 2 lägger till publik nyckel, Tesla-inloggning, parkoppling och polling.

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

Bygg Docker-imagen i `Dockerfile`. Tjänsten lyssnar på `0.0.0.0:$PORT`. Hälsokontroll: `/healthz`.

Den publika nyckeln ligger på `/.well-known/appspecific/com.tesla.3p.public-key.pem`. Den privata nyckeln, klienthemligheten och tokens hör hemma i Render, inte i repot.

För Tesla-läge behövs `VEHICLE_SOURCE=tesla`, `PUBLIC_ORIGIN`, `TESLA_CLIENT_ID`, `TESLA_CLIENT_SECRET`, `TESLA_VIN`, `TESLA_PRIVATE_KEY`, `TOKEN_ENCRYPTION_KEY`, `DATABASE_URL` och `SESSION_SECRET`. `COMMANDS_ENABLED` ska vara `false` tills fas 3. Lägg in värdena i Render-dashboarden.
