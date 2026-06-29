const nodemailer = require('nodemailer');
const logger = require('./logger');

// Configure SMTP Transporter
const transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST || 'smtp.gmail.com',
    port: process.env.SMTP_PORT || 587,
    secure: false, // true for 465, false for 587
    auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS
    }
});

// Generic HTML Wrapper Template
const getBaseTemplate = (title, content) => `
<!DOCTYPE html>
<html>
<head>
    <style>
        body { font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; background-color: #f8fafc; margin: 0; padding: 0; }
        .container { max-width: 600px; margin: 40px auto; background: #ffffff; border-radius: 12px; overflow: hidden; box-shadow: 0 10px 25px rgba(0,0,0,0.05); }
        .header { background: linear-gradient(135deg, #ff6b00, #ff9f43); padding: 30px 20px; text-align: center; color: #ffffff; }
        .header h1 { margin: 0; font-size: 28px; font-weight: 800; letter-spacing: -0.5px; }
        .header h1 span { color: #fff1e6; }
        .content { padding: 40px 30px; color: #334155; line-height: 1.6; font-size: 16px; }
        .footer { background: #f1f5f9; padding: 20px; text-align: center; color: #94a3b8; font-size: 13px; border-top: 1px solid #e2e8f0; }
        .btn { display: inline-block; background: #ff6b00; color: #ffffff; padding: 12px 25px; text-decoration: none; border-radius: 50px; font-weight: 600; margin-top: 20px; }
        .data-table { width: 100%; border-collapse: collapse; margin-top: 20px; }
        .data-table th, .data-table td { padding: 12px; border-bottom: 1px solid #e2e8f0; text-align: left; }
        .data-table th { color: #64748b; font-weight: 600; width: 40%; }
        .data-table td { font-weight: 700; color: #0f172a; }
    </style>
</head>
<body>
    <div class="container">
        <div class="header">
            <h1>Jaldi<span>Trip</span></h1>
        </div>
        <div class="content">
            <h2 style="color: #0f172a; margin-top: 0;">${title}</h2>
            ${content}
        </div>
        <div class="footer">
            &copy; ${new Date().getFullYear()} JaldiTrip. All rights reserved.<br>
            This is an automated message, please do not reply.
        </div>
    </div>
</body>
</html>
`;

exports.sendMail = async (to, subject, text, html) => {
    if (!process.env.SMTP_USER || !process.env.SMTP_PASS) {
        logger.warn('SMTP credentials not configured. Skipping email to: ' + to);
        return;
    }
    try {
        const mailOptions = { from: `"JaldiTrip" <${process.env.SMTP_USER}>`, to, subject, text, html };
        await transporter.sendMail(mailOptions);
        logger.info(`Email sent successfully to ${to}`);
    } catch (error) {
        logger.error(`Failed to send email to ${to}: ${error.message}`);
    }
};

exports.sendOtpEmail = async (to, otp) => {
    const content = `
        <p>Hello,</p>
        <p>Your One-Time Password (OTP) for JaldiTrip verification is:</p>
        <div style="font-size: 32px; font-weight: 800; color: #ff6b00; letter-spacing: 5px; margin: 20px 0; text-align: center; padding: 20px; background: #fff7f0; border-radius: 8px; border: 2px dashed #ffcda8;">${otp}</div>
        <p>This code is valid for 5 minutes. Do not share this code with anyone.</p>
    `;
    const html = getBaseTemplate('Authentication OTP', content);
    await this.sendMail(to, 'Your JaldiTrip OTP Code', `Your OTP is ${otp}`, html);
};

exports.sendWalletTopupEmail = async (to, name, amount) => {
    const content = `
        <p>Dear <strong>${name}</strong>,</p>
        <p>We have successfully processed your wallet top-up. The funds are now available in your JaldiTrip account and can be used for instant bookings!</p>
        <div style="background: #dcfce7; color: #166534; padding: 15px; border-radius: 8px; text-align: center; font-size: 20px; font-weight: 700; margin: 25px 0;">
            + INR ${Number(amount).toLocaleString('en-IN')} Added
        </div>
        <p>Thank you for choosing JaldiTrip.</p>
        <a href="http://localhost:3000/pages/dashboard.html#wallet" class="btn">View Wallet Balance</a>
    `;
    const html = getBaseTemplate('Wallet Top-up Successful', content);
    await this.sendMail(to, 'Wallet Top-up Successful - JaldiTrip', `INR ${amount} added to your wallet.`, html);
};

exports.sendInvoiceEmail = async (to, name, amount, walletUsed, method, invoiceNo, transactionId, bookingId) => {
    const content = `
        <p>Dear <strong>${name}</strong>,</p>
        <p>Your payment for Booking <strong>#${bookingId}</strong> was successful. Below is your transaction invoice.</p>
        <table class="data-table">
            <tr><th>Invoice No:</th><td>${invoiceNo}</td></tr>
            <tr><th>Transaction ID:</th><td>${transactionId}</td></tr>
            <tr><th>Payment Method:</th><td>${method}</td></tr>
            <tr><th>Amount Paid:</th><td style="color: #ff6b00;">INR ${Number(amount).toLocaleString('en-IN')}</td></tr>
            ${walletUsed > 0 ? `<tr><th>Wallet Deducted:</th><td style="color: #16a34a;">INR ${Number(walletUsed).toLocaleString('en-IN')}</td></tr>` : ''}
        </table>
        <p style="margin-top: 30px;">You can download your detailed e-ticket from your dashboard.</p>
        <a href="http://localhost:3000/pages/dashboard.html#history" class="btn">View Booking</a>
    `;
    const html = getBaseTemplate(`Payment Receipt - ${invoiceNo}`, content);
    await this.sendMail(to, `Payment Invoice - ${invoiceNo} - JaldiTrip`, `Payment of INR ${amount} successful.`, html);
};

exports.sendReviewRequestEmail = async (to, name, booking) => {
    const content = `
        <p>Hi <strong>${name}</strong>,</p>
        <p>We hope you had a fantastic time! Your booking <strong>#${booking.id}</strong> (${booking.route}) has just been marked as completed.</p>
        <p>We would love to hear about your experience. Your feedback helps us improve and guides other travelers in making better choices.</p>
        <a href="http://localhost:3000/pages/dashboard.html#history" class="btn">Write a Review</a>
        <p style="margin-top: 30px;">Thank you for choosing JaldiTrip!</p>
    `;
    const html = getBaseTemplate('How was your trip?', content);
    await this.sendMail(to, `How was your trip? Rate Booking #${booking.id}`, `We hope you enjoyed your trip. Please leave a review!`, html);
};

exports.sendBookingConfirmationEmail = async (to, name, booking) => {
    const details = booking.details || {};
    const route = details.route || [details.from, details.to].filter(Boolean).join(' -> ') || details.city || details.name || 'Trip details';
    const content = `
        <p>Dear <strong>${name}</strong>,</p>
        <p>Your booking is confirmed! Thank you for booking with JaldiTrip. Below are your booking details:</p>
        <table class="data-table">
            <tr><th>Booking ID:</th><td>#${booking.id}</td></tr>
            <tr><th>Module:</th><td style="text-transform: capitalize;">${booking.type || 'booking'}</td></tr>
            <tr><th>Service:</th><td>${details.provider || details.name || 'JaldiTrip Services'}</td></tr>
            <tr><th>Route/Details:</th><td>${route}</td></tr>
            <tr><th>Departure/Date:</th><td>${details.departureDate || details.date || 'Flexible Date'}</td></tr>
            <tr><th>Amount:</th><td style="color: #ff6b00;">INR ${Number(booking.amount).toLocaleString('en-IN')}</td></tr>
        </table>
        <p style="margin-top: 30px;">You can view and download your full ticket directly from your dashboard.</p>
        <a href="http://localhost:3000/pages/dashboard.html#history" class="btn">My Bookings</a>
    `;
    const html = getBaseTemplate(`Booking Confirmed - #${booking.id}`, content);
    await this.sendMail(to, `Booking Confirmation - #${booking.id} - JaldiTrip`, `Your booking #${booking.id} is confirmed!`, html);
};

exports.sendPremiumUpgradeEmail = async (to, name, expiresAt) => {
    const content = `
        <p>Dear <strong>${name}</strong>,</p>
        <p>Congratulations and welcome to the club! You are now a <strong>JaldiTrip Premium Member</strong>. Your exclusive travel perks are now active.</p>
        <p>Your premium membership is valid until: <strong>${new Date(expiresAt).toLocaleDateString('en-IN', { year: 'numeric', month: 'long', day: 'numeric' })}</strong>.</p>
        <p>Enjoy benefits like zero convenience fees, priority support, exclusive coupons, and early access to deals.</p>
        <a href="http://localhost:3000/pages/dashboard.html#premium" class="btn">Explore Premium Perks</a>
    `;
    const html = getBaseTemplate('Welcome to JaldiTrip Premium!', content);
    await this.sendMail(to, 'Welcome to JaldiTrip Premium!', 'Your premium membership is now active.', html);
};

exports.sendCancellationRequestEmail = async (to, name, bookingId, refundAmount) => {
    const content = `
        <p>Dear <strong>${name}</strong>,</p>
        <p>We have received your cancellation request for Booking <strong>#${bookingId}</strong>. Our team is processing it.</p>
        <table class="data-table">
            <tr><th>Booking ID:</th><td>#${bookingId}</td></tr>
            <tr><th>Status:</th><td>Cancellation Requested</td></tr>
            <tr><th>Estimated Refund:</th><td style="color: #16a34a;">INR ${Number(refundAmount).toLocaleString('en-IN')}</td></tr>
        </table>
        <p style="margin-top: 30px;">You can track the live status of your refund from your dashboard. Refunds are typically processed within 5-7 working days.</p>
        <a href="http://localhost:3000/pages/dashboard.html#history" class="btn">Track Refund Status</a>
    `;
    const html = getBaseTemplate('Booking Cancellation Request Received', content);
    await this.sendMail(to, `Cancellation Request for Booking #${bookingId}`, `We have received your cancellation request for booking #${bookingId}.`, html);
};

exports.sendPremiumExpiryEmail = async (to, name) => {
    const content = `
        <p>Hi <strong>${name}</strong>,</p>
        <p>Your JaldiTrip Premium Membership has expired. We hope you enjoyed the exclusive benefits.</p>
        <p>Your account has been switched to a normal user account. To continue enjoying perks like zero fees and exclusive discounts, please renew your membership.</p>
        <a href="http://localhost:3000/pages/dashboard.html#premium" class="btn">Renew Membership Now</a>
        <p style="margin-top: 30px;">We look forward to having you back in the club!</p>
    `;
    const html = getBaseTemplate('Your Premium Membership Has Expired', content);
    await this.sendMail(to, 'Your JaldiTrip Premium Membership Has Expired', 'Your premium membership has expired. Renew now to continue enjoying benefits.', html);
};