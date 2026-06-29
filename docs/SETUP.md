# JaldiTrip Setup

## Project Structure

```text
JaldiTrip/
  frontend/
    index.html
    pages/
      login.html
      signup.html
      search.html
      dashboard.html
      admin.html
    assets/
      css/app.css
      js/
  backend/
    server.js
    src/
      app.js
      config/
      controllers/
      middleware/
      models/
      routes/
      utils/
    .env.example
  database/
    schema.sql
```

## Local Setup

1. Create MySQL database and tables:

```sql
SOURCE database/schema.sql;
```

2. Configure backend environment:

```bash
cd backend
copy .env.example .env
```

3. Edit `.env` with your existing MySQL credentials.

4. Start the API and frontend server:

```bash
npm start
```

5. Open:

```text
http://localhost:3000
```

## Demo Auth Notes

- OTP demo value: `123456`
- Google login is implemented as an API flow stub for local demos. Replace it with Google Identity Services token verification before production launch.
- AI chat integration uses Groq and requires `GROQ_API_KEY` in your backend `.env` for live responses.
- Admin routes require a user with `role = 'admin'` in the `users` table.

## Main API Routes

- `POST /api/auth/signup`
- `POST /api/auth/login`
- `POST /api/auth/google`
- `POST /api/auth/otp/send`
- `POST /api/search/ai/chat`
- `GET /api/search/:type`
- `GET /api/dashboard/me`
- `GET /api/bookings`
- `POST /api/bookings`
- `POST /api/payments`
- `GET /api/admin/analytics`
- `GET /api/admin/users`
- `GET /api/admin/bookings`

## Production Deployment

1. Set strong production env values:
   - `NODE_ENV=production`
   - strong `JWT_SECRET`
   - managed MySQL credentials
   - strict rate limit values

2. Run schema migrations on the production MySQL database.

3. Serve through a reverse proxy such as Nginx:
   - terminate HTTPS
   - proxy `/api` and static frontend traffic to Node
   - enable gzip/brotli at proxy level

4. Replace demo integrations:
   - Google token verification
   - SMS/email OTP provider
   - payment gateway webhooks
   - email/push notification provider

5. Add process management:
   - PM2, Docker, or platform process manager
   - centralized logs
   - health checks
   - database backups

## Architecture Notes

- Homepage stays intentionally minimal.
- Guest users can search modules and browse offers/packages.
- User and premium features render inside `dashboard.html`.
- Admin features render inside `admin.html` and are protected by JWT role middleware.
- Backend uses controllers, models, middleware, routes and reusable utilities.
