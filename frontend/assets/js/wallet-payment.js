document.addEventListener('DOMContentLoaded', async () => {

    if (!requireLogin()) return;

    const params = new URLSearchParams(window.location.search);
    const purpose = params.get('purpose');
    let amountStr = params.get('amount');
    let amount = Number(amountStr);
    const paymentMethodFromUrl = params.get('method');

    // Default to ₹999 if the purpose is premium and no amount is explicitly passed
    if (purpose === 'premium' && !amountStr) {
        amount = 999;
        amountStr = '999';
    }

    if (!amountStr || isNaN(amount) || amount <= 0) {
        Swal.fire({
            icon: 'error',
            title: 'Invalid Amount',
            text: 'Redirecting to wallet page...'
        });

        setTimeout(() => {
            window.location.href =
                '/pages/dashboard.html#wallet';
        }, 1500);

        return;
    }

    document.getElementById('displayAmount').textContent =
        formatMoney(amount);

    if (purpose === 'premium') {
        document.title = 'Premium Membership Payment - JaldiTrip';
        // Update page elements for premium
        document.getElementById('paymentPageTitle').textContent = 'Premium Membership Payment';
        document.getElementById('paymentPageDesc').textContent = 'Complete the payment to unlock exclusive premium features.';
        
        // Update icon for premium
        const walletIcon = document.querySelector('.wallet-icon i');
        if (walletIcon) {
            walletIcon.className = 'bi bi-crown-fill';
        }
    } else if (purpose === 'booking') {
        document.title = 'Secure Booking Payment - JaldiTrip';
        document.getElementById('paymentPageTitle').textContent = 'Secure Booking Payment';
        document.getElementById('paymentPageDesc').textContent = 'Complete payment for your ticket booking.';
        
        const walletIcon = document.querySelector('.wallet-icon i');
        if (walletIcon) {
            walletIcon.className = 'bi bi-ticket-perforated-fill';
        }
    }

    const form = document.getElementById('paymentForm');
    const payBtn = document.getElementById('payBtn');
    const errorPanel = document.getElementById('paymentError');

    const paymentCards =
        document.querySelectorAll('.payment-card');

    const upiSection = document.getElementById('upiSection');
    const upiQrCode = document.getElementById('upiQrCode');
    const cardSection = document.getElementById('cardSection');
    const netBankingSection = document.getElementById('netBankingSection');
    
    // Input Formatting (Masking) for Card Details
    const cardNumberInput = document.getElementById('cardNumber');
    const cardExpiryInput = document.getElementById('cardExpiry');
    
    if (cardNumberInput) {
        cardNumberInput.addEventListener('input', (e) => {
            let val = e.target.value.replace(/\D/g, ''); // Remove non-digits
            e.target.value = val.match(/.{1,4}/g)?.join(' ') || ''; // Add space every 4 digits
        });
    }
    
    if (cardExpiryInput) {
        cardExpiryInput.addEventListener('input', (e) => {
            let val = e.target.value.replace(/\D/g, '');
            e.target.value = val.length > 2 ? val.substring(0, 2) + '/' + val.substring(2, 4) : val;
        });
    }

    let merchantUpiId = 'jalditrip@upi';
    try {
        const config = await API.request('/payments/config/upi');
        if (config && config.upiId) merchantUpiId = config.upiId;
    } catch(e) {
        console.warn('Failed to fetch UPI config:', e.message);
    }

    function togglePaymentSections(method) {
        upiSection.classList.add('hidden');
        cardSection.classList.add('hidden');
        netBankingSection.classList.add('hidden');
        
        if (method === 'Google Pay' || method === 'PhonePe') {
            const cleanUpiId = merchantUpiId.trim();
            const formattedAmount = Number(amount).toFixed(2);
            // Dynamic transaction description based on purpose (Wallet vs Premium vs Booking)
            let transactionDesc = 'Wallet_Topup';
            if (purpose === 'premium') {
                transactionDesc = 'Premium_Upgrade';
            } else if (purpose === 'booking') {
                transactionDesc = `Booking_${params.get('bookingId')}`;
            }
            const upiString = `upi://pay?pa=${cleanUpiId}&pn=JaldiTrip&tn=${transactionDesc}&am=${formattedAmount}&cu=INR`;
            upiQrCode.src = `https://api.qrserver.com/v1/create-qr-code/?size=180x180&data=${encodeURIComponent(upiString)}`;
            upiSection.classList.remove('hidden');
        } else if (method === 'Card') {
            cardSection.classList.remove('hidden');
        } else if (method === 'Net Banking') {
            // Net Banking is optional; can skip for premium if needed
            netBankingSection.classList.remove('hidden');
        }
    }

    // Pre-select the payment method if passed in URL from dashboard
    if (paymentMethodFromUrl) {
        const targetRadio = document.querySelector(`input[name="paymentMethod"][value="${paymentMethodFromUrl}"]`);
        if (targetRadio) {
            targetRadio.click();
        }
    }

    togglePaymentSections('Google Pay'); // Default checked method

    paymentCards.forEach(card => {

        card.addEventListener('click', () => {

            paymentCards.forEach(c =>
                c.classList.remove('active'));

            card.classList.add('active');

            card.querySelector('input').checked = true;

            const method = card.querySelector('input').value;
            togglePaymentSections(method);
        });
    });

    form.addEventListener('submit', async (e) => {

        e.preventDefault();

        const selectedMethod = document.querySelector('input[name="paymentMethod"]:checked').value;
        if (selectedMethod === 'Google Pay' || selectedMethod === 'PhonePe') {
            const userUpiId = document.getElementById('userUpiId').value.trim();
            if (!userUpiId) {
                Swal.fire({ icon: 'warning', title: 'UPI ID Required', text: 'Please enter your UPI ID to proceed.' });
                return;
            }
        } else if (selectedMethod === 'Card') {
            const cNum = document.getElementById('cardNumber').value.trim();
            const cExp = document.getElementById('cardExpiry').value.trim();
            const cCvv = document.getElementById('cardCvv').value.trim();
            const cName = document.getElementById('cardName').value.trim();
            if (cNum.length < 19 || cExp.length < 5 || cCvv.length < 3 || !cName) {
                Swal.fire({ icon: 'warning', title: 'Missing Details', text: 'Please fill all card details to proceed.' });
                return;
            }
        } else if (selectedMethod === 'Net Banking') {
            const bank = document.getElementById('bankSelect').value;
            const nbUserId = document.getElementById('netBankingUserId').value.trim();
            const nbPassword = document.getElementById('netBankingPassword').value.trim();
            if (!bank || !nbUserId || !nbPassword) {
                Swal.fire({ icon: 'warning', title: 'Missing Details', text: 'Please select a bank and enter your login credentials to proceed.' });
                return;
            }
        }

        errorPanel.classList.add('hidden');

        const originalText = payBtn.innerHTML;

        payBtn.disabled = true;

        payBtn.innerHTML = `
            <span class="spinner-border spinner-border-sm me-2"></span>
            Processing Payment...
        `;

        Swal.fire({
            title: 'Processing Payment...',
            html: 'Please wait while we securely process your transaction.',
            allowOutsideClick: false,
            didOpen: () => {
                Swal.showLoading();
            }
        });

        try {
            if (purpose === 'premium') {
                // Handle Premium Upgrade Payment
                const selectedMethod = document.querySelector('input[name="paymentMethod"]:checked').value;
                
                await Promise.all([
                    API.request('/user/premium/upgrade', { 
                        method: 'POST', 
                        body: JSON.stringify({ paymentMethod: selectedMethod }) 
                    }),
                    new Promise(resolve => setTimeout(resolve, 2500)) // Simulate gateway time
                ]);

                if (typeof confetti === 'function') {
                    confetti({ particleCount: 250, spread: 120, origin: { y: 0.6 } });
                }

                payBtn.innerHTML = '<i class="bi bi-check-circle-fill me-2"></i> Upgrade Successful';
                payBtn.style.background = 'linear-gradient(135deg,#16a34a,#22c55e)';

                await Swal.fire({
                    icon: 'success',
                    title: 'Upgrade Successful!',
                    html: `<div>Welcome to <strong>JaldiTrip Premium!</strong><br><small>Enjoy exclusive deals, early access, and priority support.</small></div>`,
                    timer: 2500,
                    showConfirmButton: false
                });

                window.location.href = '/pages/dashboard.html#premium';

            } else if (purpose === 'booking') {
                // Handle Booking Payment
                const selectedMethod = document.querySelector('input[name="paymentMethod"]:checked').value;
                const bookingId = params.get('bookingId');
                const walletUsed = Number(params.get('walletUsed') || 0);

                await Promise.all([
                    API.request('/payments', {
                        method: 'POST',
                        body: JSON.stringify({
                            bookingId: Number(bookingId),
                            amount,
                            method: selectedMethod,
                            walletUsed
                        })
                    }),
                    new Promise(resolve => setTimeout(resolve, 2500))
                ]);

                if (typeof confetti === 'function') {
                    confetti({ particleCount: 250, spread: 120, origin: { y: 0.6 } });
                }

                payBtn.innerHTML = '<i class="bi bi-check-circle-fill me-2"></i> Booking Confirmed';
                payBtn.style.background = 'linear-gradient(135deg,#16a34a,#22c55e)';

                await Swal.fire({
                    icon: 'success',
                    title: 'Booking Confirmed!',
                    text: `Payment of ₹${amount} completed successfully.`,
                    timer: 2500,
                    showConfirmButton: false
                });

                window.location.href = '/pages/dashboard.html#history';
            } else {
                // Handle Wallet Top-up (existing logic)
                const selectedMethod = document.querySelector('input[name="paymentMethod"]:checked').value;
                
                await Promise.all([
                    API.request('/payments/wallet/add', { 
                        method: 'POST', 
                        body: JSON.stringify({ amount, paymentMethod: selectedMethod }) 
                    }),
                    new Promise(resolve => setTimeout(resolve, 3500))
                ]);

                if (typeof confetti === 'function') {
                    confetti({
                        particleCount: 250,
                        spread: 120,
                        origin: { y: 0.6 }
                    });
                }

                payBtn.innerHTML =
                    '<i class="bi bi-check-circle-fill me-2"></i> Payment Successful';

                payBtn.style.background =
                    'linear-gradient(135deg,#16a34a,#22c55e)';

                await Swal.fire({
                    icon: 'success',
                    title: 'Payment Successful',
                    text: `₹${amount} added to your wallet`,
                    timer: 2500,
                    showConfirmButton: false
                });

                window.location.href =
                    '/pages/dashboard.html#wallet';
            }

        } catch (error) {
            errorPanel.textContent =
                error.message ||
                'Payment failed. Please try again.';

            errorPanel.classList.remove('hidden');

            payBtn.innerHTML = originalText;
            payBtn.disabled = false;

            Swal.fire({
                icon: 'error',
                title: 'Payment Failed',
                text: error.message
            });
        }
    });

});