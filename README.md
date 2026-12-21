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

För Tesla-läge behövs `VEHICLE_SOURCE=tesla`, `PUBLIC_ORIGIN`, `TESLA_CLIENT_ID`, `TESLA_CLIENT_SECRET`, `TESLA_VIN`, `TESLA_PRIVATE_KEY`, `TOKEN_ENCRYPTION_KEY`, `SESSION_SECRET` och antingen `DATABASE_URL` eller `REDIS_URL`. `COMMANDS_ENABLED` ska vara `false` tills fas 3. Lägg in värdena i Render-dashboarden. Krypterade Tesla-tokens sparas i Key Value när `REDIS_URL` finns, annars i databasen. Utan båda försvinner inloggningen när den fria tjänsten startar om. Anrop till Fleet API skickar `Content-Type: application/json`. `TESLA_VIN` ska vara bilens VIN. Om Tesla svarar 404 slår servern upp bilen i kontots fordonslista, och i produktlistan om den första listan är tom. Regionen hämtas från `GET /api/1/users/region`.
