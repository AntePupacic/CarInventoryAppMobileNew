# Auto dijelovi – Inventar (mobilna aplikacija)

Mobilna verzija desktop aplikacije `CarInventoryApp`: React Native + Expo (SDK 58), Expo Router. Radi u **Expo Go** (bez vlastitog builda).
Podaci su na poslužitelju **CarInventoryRestApi** (NestJS + PostgreSQL, prijava JWT tokenom).

## Spajanje na poslužitelj

Aplikacija se spaja izravno na **CarInventoryRestApi na portu 9000**. Adresa je fiksna i ne mijenja se u aplikaciji:

- web i iOS simulator: `http://localhost:9000`
- Android emulator: `http://10.0.2.2:9000`
- druga adresa (npr. pravi mobitel u lokalnoj mreži): u datoteku `.env` ovog projekta upišite `EXPO_PUBLIC_API_URL=http://192.168.1.10:9000` i ponovno pokrenite `npx expo start`

Na računalu pokrenite poslužitelj: `npm run start:prod` u CarInventoryRestApi.
NestJS po zadanom sluša samo na `127.0.0.1`. Da bi mu pristupio mobitel iz mreže, u `.env` poslužitelja postavite `HOST=0.0.0.0`.

## Pokretanje

```bash
npm install
npx expo start
```

Na mobitelu otvorite **Expo Go** i skenirajte QR kod (mobitel i računalo na istoj mreži; ako ne radi: `npx expo start --tunnel`).

Prijava: **bogdan / bogdan123** (lozinku promijenite u Postavkama).

## Pokretanje u pregledniku (web)

Paketi za web (`react-dom`, `react-native-web`) već su u projektu, pa nije potrebna dodatna instalacija.

```bash
npx expo start --web
```

Aplikacija se otvara na **http://localhost:8081**. Ako je `npx expo start` već pokrenut, u terminalu pritisnite **`w`**.

Na webu se aplikacija spaja na **`http://localhost:9000`**.

**CORS:** web aplikacija (`localhost:8081`) i API (`localhost:9000`) nisu na istom originu, pa preglednik traži CORS. U `.env` u CarInventoryRestApi dodajte origin web aplikacije i ponovno pokrenite NestJS:

```
CORS_ORIGINS=http://localhost:8081
```

Bez toga prijava ne prolazi, a u konzoli preglednika (F12) piše *„blocked by CORS policy”*.

Razlike u odnosu na mobitel:
- tokeni se spremaju u `localStorage` preglednika (na mobitelu u SecureStore)
- kamera nije dostupna, a fotografija se bira kao datoteka s računala
- izvoz u Excel i sigurnosna kopija preuzimaju se kao datoteka umjesto da se otvori izbornik za dijeljenje

Statički build za web: `npx expo export -p web` (rezultat je u mapi `dist/`).

## Što aplikacija ima

- Katalog dijelova po kategorijama, pretraga (bez obzira na kvačice, kataloški/OE broj s razmacima i crticama), filtri (proizvođač, karakteristike, niska zaliha), sortiranje
- **Vozila za dijelove** – cijelo vozilo kao stavka inventara (VIN, godina, km, stanje…; gorivo/motor/snaga se popune sami) i dijelovi skinuti s njega
- Unos/uređivanje/kopiranje dijelova, fotografija kamerom ili iz galerije, karakteristike, vozila, OE brojevi, povezani dijelovi
- Zalihe: ulaz, izlaz, inventura, povijest promjena s razdobljima i zbrojevima
- Izvoz u Excel (dijelovi i povijest zaliha) – dijeli se preko izbornika za dijeljenje (e-mail, Drive, WhatsApp…)
- Administracija kategorija, karakteristika, proizvođača i vozila; uvoz ugrađenih kataloga
- Sigurnosna kopija baze s poslužitelja (Postavke)

## Podaci i sigurnosna kopija

Podaci i fotografije su na poslužitelju (PostgreSQL). Sigurnosnu kopiju izrađuje poslužitelj (`pg_dump`), a aplikacija je samo preuzima.

## Razvoj

```bash
npx tsc --noEmit   # provjera tipova
npx expo lint      # lint
npm test           # testovi
```

Za build instalacijske datoteke (APK/AAB) koristi se EAS: `npx eas-cli@latest build -p android --profile preview`.
