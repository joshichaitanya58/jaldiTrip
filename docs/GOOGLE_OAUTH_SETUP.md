# Google OAuth Setup Guide for JaldiTrip

## Overview
This guide explains how to set up professional Google OAuth 2.0 authentication for JaldiTrip using Google Cloud Console.

---

## Step 1: Create a Google Cloud Project

1. Go to [Google Cloud Console](https://console.cloud.google.com/)
2. Click the **Project** dropdown at the top
3. Click **NEW PROJECT**
4. Enter project name: `JaldiTrip`
5. Click **CREATE**
6. Wait for the project to be created (this takes ~1 minute)

---

## Step 2: Enable Google Identity Services API

1. In the Google Cloud Console, go to **APIs & Services** > **Library**
2. Search for `Google Identity Services API`
3. Click on it and select **ENABLE**
4. Wait for the API to be enabled

---

## Step 3: Create OAuth 2.0 Credentials

1. Go to **APIs & Services** > **Credentials**
2. Click **+ CREATE CREDENTIALS** (top left)
3. Select **OAuth client ID**
4. If prompted to create a consent screen first:
   - Click **CREATE CONSENT SCREEN**
   - Select **External** user type
   - Click **CREATE**

### Configure Consent Screen:

**OAuth consent screen form:**
- **App name:** `JaldiTrip`
- **User support email:** Your email address
- **App logo:** (optional, can skip)
- **App domain:**
  - Authorized domains: `localhost:3000` (for local), or your production domain
- **Developer contact:** Your email address
- Click **SAVE AND CONTINUE**

**Scopes:**
- No additional scopes needed (Google will auto-select)
- Click **SAVE AND CONTINUE**

**Test users:**
- Add your Gmail address as a test user
- Click **SAVE AND CONTINUE**
- Click **BACK TO DASHBOARD**

### Create OAuth Credentials:

1. Go back to **Credentials** tab
2. Click **+ CREATE CREDENTIALS** > **OAuth client ID**
3. **Application type:** Select `Web application`
4. **Name:** `JaldiTrip Web Client`
5. **Authorized JavaScript origins:**
   ```
   http://localhost:3000
   http://localhost
   http://127.0.0.1:3000
   ```
6. **Authorized redirect URIs:**
   ```
   http://localhost:3000/callback
   http://localhost:3000/pages/dashboard.html
   http://localhost:3000/pages/login.html
   ```
7. Click **CREATE**

---

## Step 4: Copy Credentials

A popup will appear with your credentials. **Copy the `Client ID`** (looks like: `738971616563-xxxxx.apps.googleusercontent.com`)

---

## Step 5: Update Backend Environment Variables

Edit `backend/.env`:

```env
# ... existing variables ...

# Google OAuth Configuration
GOOGLE_CLIENT_ID=YOUR_CLIENT_ID_HERE
```

**Replace** `YOUR_CLIENT_ID_HERE` with the copied Client ID.

### Example:
```env
GOOGLE_CLIENT_ID=123456789-abc123def456.apps.googleusercontent.com
```

---

## Step 6: Frontend Configuration

The frontend now automatically fetches the Client ID from the backend API endpoint `/api/auth/config/google`.

No hardcoding needed! The app will:
1. Fetch the Client ID from backend when the login page loads
2. Initialize the Google Sign-In button
3. Show an error message if the Client ID is not configured

---

## Step 7: Test the Setup

### Local Testing:

1. **Start the backend:**
   ```bash
   cd backend
   npm install
   npm start
   ```

2. **Open login page:**
   ```
   http://localhost:3000/pages/login.html
   ```

3. **You should see:**
   - A Google Sign-In button below the manual login form
   - The button should be clickable and show the Google branding

4. **Click the button:**
   - You'll be prompted to select or login with a Google account
   - After authentication, you'll be redirected to the dashboard

---

## Step 8: Production Deployment

For production, update your `.env` file on the server:

```env
GOOGLE_CLIENT_ID=YOUR_PRODUCTION_CLIENT_ID
```

And add your production domain to **Authorized JavaScript origins** and **Authorized redirect URIs** in Google Cloud Console:

- **Authorized JavaScript origins:** `https://yourdomain.com`
- **Authorized redirect URIs:**
  ```
  https://yourdomain.com/callback
  https://yourdomain.com/pages/login.html
  ```

---

## Troubleshooting

### Problem: "Google OAuth not configured"

**Solution:** 
- Ensure `GOOGLE_CLIENT_ID` is set in `backend/.env`
- Restart the backend server
- Check browser console for errors

### Problem: Google button not showing

**Solution:**
- Check browser console (F12 > Console tab)
- Verify that `/api/auth/config/google` returns the Client ID
- Clear browser cache and reload

### Problem: "Invalid Client ID" error after clicking button

**Solution:**
- Verify the Client ID in `.env` is correct
- Check that `localhost:3000` is in **Authorized JavaScript origins**
- Ensure the token verification endpoint uses the same Client ID

### Problem: Redirect not working after login

**Solution:**
- Add the redirect URI to **Authorized redirect URIs** in Google Cloud Console
- For local: `http://localhost:3000/pages/dashboard.html`
- For production: `https://yourdomain.com/pages/dashboard.html`

---

## Technical Details

### Backend OAuth Flow:

1. **Frontend sends token:**
   ```javascript
   POST /api/auth/google
   {
     "credential": "eyJhbGciOiJSUzI1NiIsImtpZCI6IjEifQ..."
   }
   ```

2. **Backend verifies token:**
   - Uses `google-auth-library` to verify the token
   - Extracts user email and name from the token
   - Creates or updates user in database
   - Returns JWT token for session

3. **Frontend stores session:**
   - Stores JWT in localStorage
   - Redirects to dashboard

### Security Notes:

- The Client Secret is **never** exposed to the frontend
- Frontend sends only the **ID Token** (not the refresh token)
- Backend verifies the token using the Google Auth Library
- All communication over HTTPS in production

---

## Additional Resources

- [Google Identity Services Docs](https://developers.google.com/identity/gsi/web)
- [Google Cloud Console](https://console.cloud.google.com/)
- [OAuth 2.0 Documentation](https://developers.google.com/identity/protocols/oauth2)

---

## Support

If you encounter issues:
1. Check the browser console (F12)
2. Check the backend logs
3. Verify all environment variables are set correctly
4. Ensure your Google Cloud project is active and billing is enabled
