# Beslut

## Fas 1 utan Tesla-konto

Specen säger att fas 1 ska byggas mot simulatorn, utan Tesla-konto. Den deployade appen kör därför `VEHICLE_SOURCE=sim`.

## Simulatorstyrning

`COMMANDS_ENABLED=false` är standard för en riktig bil. Simulatorn får ta emot kommandon även när flaggan är av, så att gränssnittet kan provas. En Tesla-källa nekas kommandon tills fas 3.

## Session i simulatorläge

Parkoppling med Tesla-konto hör till fas 2. I simulatorläge skapar servern en lokal session så att dashboarden går att öppna direkt. Kommandon kräver fortfarande session, Origin-kontroll och CSRF-token.

## 3D utan WebGL

Specen förbjuder WebGL så att bilens webbläsare och vanliga tester räcker. Djupet ritas därför med perspektivprojektion i Canvas 2D. Himmel och stad står still. Bara vägmarkeringar och gatlyktor rör sig, i takt med hastigheten, och vägen böjer sig med sidacceleration. Horisonten skiftar till grönt vid regenerering. Lugnt läge och `prefers-reduced-motion` stänger av rörelsen men behåller en stillbild.

## Formspråk

Färgerna har fasta roller. Rött är bilen själv: hastighet, skanner och röstmodul. Bärnsten är mätvärden. Grönt är energi som kommer tillbaka och kvitterade kommandon. Isblått är det som går att trycka på, och inget annat.

Siffror som ska avläsas snabbt ritas som sjusegment i SVG (`instruments/Segments.tsx`), utan extra typsnitt. Släckta segment syns svagt.

## Skannern visar status

`beam.ts` håller ett enda svep som delas av skannern, vägens röda reflex och bilens nos. Lägena är: lugnt svep i vila, dämpat under färd, snabbare vid laddning, snabbt medan ett kommando väntar, dubbelsvep vid kvittens, blinkande ändar vid fel, svag puls när bilen sover och släckt vid offline.

## En bildloop

Alla instrument lyssnar på samma `requestAnimationFrame` i `ticker.ts`. Vägen och gatan ritas högst 33 gånger per sekund. Om bilderna tar över 40 ms under en längre tid sänks upplösningen och takten till hälften. Loopen stannar när sidan är dold.

## Kvittens och två tryck

Knappens lampa visar väntar, klart eller fel, och röstmodulen säger resultatet i text. Klass C kräver två tryck inom tre sekunder. Kommandon som saknar mening utan ett valt värde visas inte som knappar i Kontroll eller byggaren. De sänds bara från sina reglage.

## Scenarier i simulatorn

Simulatorn startar i `highway`, och parkeringsläget gick inte att nå från körläget. I simulatorläge är därför statusen i överkanten en knapp som öppnar scenarierna.

## Halv skärm under färd

Fotot från bilen visar webbläsaren på högra halvan, med adressfältet synligt. Skärmens hörn och webbläsarens innehållsyta mättes i fotot och rätades upp med perspektiv. Mot Junipers hela yta 1306 × 735 blir innehållet cirka 741 × 573 CSS-pixlar. Det är lägre än körlägets 804 × 638, så rutnätets minimihöjd 300 px klippte dockan och hastigheten 120 px målades in i effektbågen. Under 610 px höjd krymper körläget därför marginal, mellanrum, rader, hastighet och båge. Tryckytorna stannar på 72 px. Helskärm och 804 × 638 behåller de större måtten.

## Körlägets vyknappar

På 804 px får klimat, stolvärme, volym och vyknapparna inte plats på en rad med 72 px tryckytor och 12 px mellanrum. Vyknapparna KÖR, MEDIA och KLIMAT ligger därför på medieraden, som har ledig yta. Dockan behåller klimat, stolvärme och volym.

## CSRF efter omstart

Sessionen är signerad och överlever omstart. Om CSRF-cookien saknas eller inte matchar sessionen skriver servern en ny cookie. Klienten skapar en ny session och försöker kommandot igen om servern svarar att CSRF nekades.

## Render

Appen byggs som Docker-image eftersom frontend behöver Node och backend behöver Python. Fas 1 kör simulatorn. SQLite räcker för en första deploy, men layouter försvinner när den fria tjänsten startar om.

## Databas

Layouter, widgets och scener sparas i Postgres när `DATABASE_URL` finns. Annars används SQLite. På Render är filsystemet tillfälligt, så Postgres behövs för att layouter ska överleva omstart.

## Katalog

Katalogen innehåller de Fleet Telemetry-fält som gäller Model Y, med svenska namn. Semi- och Cybertruck-fält är utelämnade. Hastighet och sträcka räknas om från mph och miles på servern.

## Strömtecken

Effekt beräknas som packspänning × packström / 1000. Simulatorn använder positiv ström vid förbrukning och negativ vid regenerering. Tecknet ska kontrolleras mot verklig bildata i fas 2.

## Fas 2, läsning

Tokenbytet går mot `https://fleet-auth.prd.vn.cloud.tesla.com/oauth2/v3/token`. `vehicle_data` anropas med query-parametern `endpoints`, URL-kodad och separerad med semikolon, inklusive `location_data`.

Konto-id läses från access-tokenens `sub`, eftersom `users/me` kräver behörigheten `user_data` som specen inte begär. Första godkända inloggningen låser kontot.

Packspänning, packström, energi kvar och detaljerad laddstatus saknar publicerad `vehicle_data`-sökväg och lämnas tomma. Däcktryck bak till höger lämnas också tomt, eftersom Teslas tabell anger samma sökväg som fram till höger.

När bilen sover eller är offline väcks den inte. Servern läser `vehicle_data_cached`, som inte väcker bilen, och behåller senaste kördata.

Den deployade tjänsten stannar på simulatorn tills Tesla-nycklarna finns i Render. Den publika nyckeln serveras ändå, så domänen kan registreras.

## Tesla-inloggning efter omstart

Klockan 17:37 startade den fria tjänsten om. Sessioncookien fanns kvar, men Tesla-tokens låg i SQLite på det tillfälliga filsystemet och försvann. Dashboarden öppnades därför som parkopplad, läsningen misslyckades utan logg, och skärmen visade offline med tomma värden. Krypterade tokens sparas i Key Value när `REDIS_URL` finns. Saknas refresh-token räknas sessionen som oparad, så parkopplingen visas igen. Misslyckad billäsning loggas utan hemligheter. Arbetsytans enda lediga Postgres används av en annan tjänst och rörs inte. En gratis Key Value överlever omstart av webbtjänsten, men tappar data om själva Key Value-instansen startar om.

## Tesla-läsning kräver JSON-huvuden

Klockan 18:55 var parkopplingen godkänd, men `GET /api/1/vehicles/{vin}` misslyckades och skärmen visade offline med tomma värden. Anropet skickade bara `Authorization`. Tesla kräver `Content-Type: application/json` på Fleet API-anrop och anger 406 när det huvudet saknas. Billäsning och väckning skickar därför `Content-Type` och `Accept`. Loggen tar med statuskod och Teslas korta felkod, utan svarstext som kan innehålla biluppgifter.

## Billäsning 404 efter JSON-huvuden

Klockan 19:00 svarade Tesla `404 not_found` på `GET /api/1/vehicles/{vin}`. Fleet API kräver bilens VIN i sökvägen. Vid 404 läser servern `GET /api/1/vehicles` och matchar konfigurerat värde mot VIN, `id` eller `id_s`. Om en bil matchar används dess VIN. Loggen anger bara antal bilar och om det konfigurerade värdet har VIN-format.

## Tom fordonslista efter 404

Klockan 19:03 var listan tom och VIN-läsningen gav 404, så skärmen stannade på offline. Ett tomt `response` räknades som noll bilar även när Tesla skickade `null` eller en felkod. Servern frågar först `GET /api/1/users/region` och använder den Fleet API-adress Tesla anger, om adressen är en Tesla-värd. Om fordonslistan är tom läses `GET /api/1/products`. Finns exakt en bil på kontot används den. Loggen skiljer på tom lista, `null` och felkod, och anger om token har ett konto och `vehicle_device_data`, utan konto-id eller VIN. Skärmen visar då att Tesla inte ser någon bil, i stället för bara offline.
