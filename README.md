# JaldiTrip — Travel Booking & Trip Planning Platform ✈️

JaldiTrip is a travel-booking web application designed to bring **flights, trains, buses, hotels, and holiday packages** together in one place. It includes a responsive search interface, user accounts, booking management, payments/wallet flows, dashboards, and an admin area.

<p align="center">
  <strong>Multi-Category Travel Search · Booking Management · User Dashboard · Admin Tools · AI Travel Chat</strong>
</p>

## Overview

JaldiTrip provides a single interface for discovering travel options and managing trip-related activity. The frontend is served by an Express backend, which exposes REST API routes for authentication, search, bookings, payments, dashboards, and administration.

**Important:** This repository includes demo/fallback inventory and demo integrations. Verify live provider data, payment confirmation, and identity verification before using the application for real bookings or transactions.

## Features

### Travel Search
- Search across flights, trains, buses, hotels, and holiday packages.
- Select origins, destinations, dates, passengers, classes, and package themes where applicable.
- Browse destination and location suggestions.
- Display search results with travel details and prices.
- Use fallback sample inventory when live search providers are unavailable.
- Cache recent API/database results to reduce duplicate requests.

### Accounts & User Dashboard
- Sign up and log in.
- OTP-based account flows.
- JWT-protected user and admin routes.
- View dashboard information and booking history.
- Manage bookings, cancellation requests, refund status, and reviews.
- Support for normal and premium membership roles.

### Booking & Payments
- Create and view bookings.
- Track booking status and reference/PNR details.
- Submit cancellation requests and check refund status.
- Payment records and wallet/payment UI.
- Passenger and seat-related data models.

### AI & Recommendations
- AI travel chat endpoint.
- Travel recommendation endpoint.
- Optional Groq integration through an API key.
- Location/city data and seat-safety service utilities.

### Administration
- Admin analytics.
- User and booking management endpoints.
- Role-protected admin interface.

### Interface
- Responsive HTML, CSS, and JavaScript frontend.
- Bootstrap 5 and Bootstrap Icons.
- Searchable city selectors using Choices.js.
- Dashboard, login, signup, search, payment, and admin pages.

## Tech Stack

| Technology | Purpose |
|---|---|
| Node.js | Backend runtime |
| Express.js | REST API and static frontend server |
| MySQL | Users, travel inventory, bookings, and payments |
| `mysql2` | MySQL connection pool |
| JWT | API authentication |
| `bcryptjs` | Password hashing |
| Google Auth Library | Google sign-in integration support |
| Nodemailer | Email delivery |
| HTML5, CSS3, JavaScript | Frontend |
| Bootstrap 5 | Responsive UI components |
| Choices.js | Searchable select controls |
| Groq API (optional) | AI chat/recommendations |
| RapidAPI integrations (optional) | External travel/location data, depending on configuration |

## Project Structure

```text
jaldiTrip/
├── backend/
│   ├── server.js                  # Server startup and database initialization
│   ├── package.json               # Backend dependencies and scripts
│   ├── data/
│   │   ├── cities.json            # City/location data
│   │   └── locations.json         # Location data
│   ├── src/
│   │   ├── app.js                 # Express app and API registration
│   │   ├── config/                # Database configuration and initialization
│   │   ├── controllers/            # Auth, search, booking, payment, dashboard
│   │   ├── middleware/             # Authentication, validation, security, errors
│   │   ├── models/                 # User and booking models
│   │   ├── routes/                 # API route definitions
│   │   ├── services/               # Location and seat-safety services
│   │   └── utils/                  # Mailer, logging, caching, booking helpers
│   ├── tests/                      # Auth and booking tests
│   └── vercel.json                 # Backend deployment configuration
├── database/
│   ├── schema.sql                  # MySQL tables and indexes
│   └── migrate.js                  # Database migration utility
├── docs/
│   ├── SETUP.md                    # Additional setup and deployment notes
│   └── GOOGLE_OAUTH_SETUP.md       # Google OAuth setup notes
└── frontend/
    ├── index.html                  # Landing page
    ├── pages/                      # Login, signup, search, dashboard, admin
    └── assets/
        ├── css/app.css              # Main stylesheet
        ├── data/cities.json         # Frontend city data
        └── js/                      # API, auth, search, dashboard, admin, etc.
```

## Prerequisites

- Node.js and npm
- MySQL 8+ or a compatible MySQL server
- Git (optional)
- API credentials for any external services you want to enable

## Run Locally

### 1. Clone the repository

```bash
git clone https://github.com/joshichaitanya58/jaldiTrip.git
cd jaldiTrip
```

### 2. Create the database

Start MySQL and create the database:

```sql
CREATE DATABASE jalditrip CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
```

Import the schema from the project root:

```bash
mysql -u root -p jalditrip < database/schema.sql
```

Alternatively, open `database/schema.sql` in MySQL Workbench and execute it after selecting the `jalditrip` database.

### 3. Configure backend environment variables

Move to the backend directory and create a `.env` file:

```bash
cd backend
```

Add configuration similar to the following, then replace sample values with your own:

```env
PORT=3000
NODE_ENV=development

DB_HOST=localhost
DB_USER=root
DB_PASSWORD=your_mysql_password
DB_NAME=jalditrip
DB_CONNECTION_LIMIT=10

JWT_SECRET=replace_with_a_long_random_secret
JWT_KEY=replace_with_a_long_random_secret
JWT_EXPIRES_IN=1d

RATE_LIMIT_WINDOW_MS=900000
RATE_LIMIT_MAX=100

# Optional: external travel/search data
RAPIDAPI_KEY=
RAPIDAPI_HOST=
RAPIDAPI_CITIES_KEY=
RAPIDAPI_CITIES_HOST=
RAPIDAPI_TRAIN_KEY=
RAPIDAPI_TRAIN_HOST=

# Optional: AI chat
GROQ_API_KEY=
GROQ_MODEL=

# Optional: Google sign-in support
GOOGLE_CLIENT_ID=

# Optional: SMTP email
SMTP_HOST=
SMTP_PORT=587
SMTP_USER=
SMTP_PASS=

# Optional: payment display configuration
MERCHANT_UPI_ID=
```

Use the environment variable names referenced by the backend code. Do not commit `.env` or expose database passwords, JWT secrets, provider keys, or SMTP credentials.

**Database note:** The backend initializes/connects to the `jalditrip` database. Make sure the schema has been imported before starting the app.

### 4. Install dependencies

From the `backend` directory:

```bash
npm install
```

### 5. Start JaldiTrip

```bash
npm start
```

For development with automatic restart:

```bash
npm run dev
```

Open **http://localhost:3000** in your browser. The Express server serves the frontend and API from the same origin.

## API Overview

Base URL: `http://localhost:3000`

| Method | Endpoint | Purpose |
|---|---|---|
| `POST` | `/api/auth/signup` | Register an account |
| `POST` | `/api/auth/login` | Log in |
| `POST` | `/api/auth/google` | Google sign-in API flow |
| `POST` | `/api/auth/otp/send` | Request an OTP |
| `GET` | `/api/search/cities` | Retrieve city/location options |
| `GET` | `/api/search/seats` | Retrieve seat information |
| `GET` | `/api/search/:type` | Search supported travel categories |
| `GET` | `/api/search/ai/recommendations` | Request AI travel recommendations |
| `POST` | `/api/search/ai/chat` | Send a message to the travel assistant |
| `GET` | `/api/bookings` | List the authenticated user's bookings |
| `POST` | `/api/bookings` | Create a booking |
| `POST` | `/api/bookings/:id/cancel` | Request cancellation |
| `GET` | `/api/bookings/:id/refund` | Check refund status |
| `POST` | `/api/bookings/:id/review` | Submit a review |
| `GET` | `/api/dashboard/me` | Retrieve dashboard data |
| `POST` | `/api/payments` | Create/process a payment record |
| `GET` | `/api/admin/analytics` | Admin analytics |
| `GET` | `/api/admin/users` | Admin user listing |
| `GET` | `/api/admin/bookings` | Admin booking listing |

Protected routes require a valid authentication token and appropriate role. See the route files under `backend/src/routes/` for the complete API definitions and required request fields.

## Tests & Checks

The backend includes basic authentication and booking tests. Inspect `backend/tests/` for test setup and scenarios.

Syntax check:

```bash
cd backend
npm run check
```

Run the test runner:

```bash
node tests/run.js
```

Run tests against a dedicated test database and test credentials. Never point automated tests at production data.

## Deployment Notes

- Configure environment variables in the hosting provider.
- Use a managed MySQL database with network access restricted to the backend.
- Set `NODE_ENV=production` and use strong, unique secrets.
- Serve the app over HTTPS.
- Configure production CORS, rate limits, logging, and health monitoring as needed.
- Verify Google ID tokens server-side before accepting Google sign-in in production.
- Use a real OTP provider and rate-limit OTP requests.
- Integrate a payment gateway with signed webhooks and server-side transaction verification before confirming bookings or premium access.
- Confirm external travel APIs provide valid, current inventory and fares; demo fallback data is not live availability.
- If deploying frontend and backend separately, update the frontend API base URL and configure CORS.

## Security & Production Readiness

This project is a development/academic travel platform. Before processing real users, bookings, or payments:

- Review authentication, authorization, and admin role assignment.
- Keep secrets out of source control and rotate any exposed credentials.
- Validate all input on the server and use parameterized SQL queries.
- Verify payment transactions server-side; never trust a client-side success message.
- Add booking/seat concurrency controls to prevent double booking.
- Review personal-data handling, logging, retention, and account deletion.
- Add automated tests for payment, booking cancellation, refunds, and access control.

## Future Enhancements

- Connect verified live flight, train, bus, and hotel inventory providers.
- Add real payment gateway checkout and webhook reconciliation.
- Add email/SMS booking confirmations and travel reminders.
- Add itinerary builder, saved trips, and price alerts.
- Add richer accessibility support and end-to-end tests.
- Add deployment pipelines and monitoring.

## Author

**Chaitanya Joshi**

- GitHub: [@joshichaitanya58](https://github.com/joshichaitanya58)
- Portfolio: [my-portfolio-delta-virid-82.vercel.app](https://my-portfolio-delta-virid-82.vercel.app/)
- LinkedIn: [Chaitanya Joshi](https://www.linkedin.com/in/chaitanya-joshi-644b39298/)

---

<p align="center">Built with Node.js, Express, MySQL, and JavaScript.</p>
