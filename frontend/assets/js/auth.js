function showAuthError(message) {
    const el = document.getElementById('authError');
    if (!el) return;
    el.textContent = message;
    el.classList.remove('hidden');
    
    // Shake animation on error
    el.style.animation = 'none';
    el.offsetHeight; // trigger reflow
    el.style.animation = 'shake 0.5s ease-in-out';
}

function isAdminMode() {
    return new URLSearchParams(window.location.search).get('role') === 'admin';
}

function handleAuthSuccess(data) {
    if (isAdminMode() && data.user.role !== 'admin') {
        API.clearSession();
        showAuthError('This account does not have admin access.');
        return;
    }

    API.setSession(data);
    const returnUrl = localStorage.getItem('jaldi_return_url');
    if (returnUrl) {
        localStorage.removeItem('jaldi_return_url');
        window.location.href = returnUrl;
    } else {
        window.location.href = data.user.role === 'admin' ? '/pages/admin.html' : '/pages/dashboard.html';
    }
}

// Password Login Form
document.getElementById('loginForm')?.addEventListener('submit', async event => {
    event.preventDefault();
    try {
        const data = await API.request('/auth/login', {
            method: 'POST',
            body: JSON.stringify({
                identifier: document.getElementById('identifier').value.trim(),
                password: document.getElementById('password').value,
                otp: document.getElementById('loginOtp').value.trim()
            })
        });
        handleAuthSuccess(data);
    } catch (error) {
        showAuthError(error.message);
    }
});

async function handleSendOtp(purpose, identifierEl, btnEl, otpEl = null) {
    const identifier = identifierEl.value.trim();
    if (!identifier) {
        Swal.fire({ icon: 'warning', title: 'Input Required', text: `Please enter your ${identifierEl.type === 'email' ? 'email address' : 'email or phone'} first.` });
        return;
    }

    const originalText = btnEl.textContent;
    btnEl.disabled = true;
    btnEl.textContent = 'Sending...';

    try {
        const res = await API.request('/auth/otp/send', {
            method: 'POST',
            body: JSON.stringify({ purpose, email: identifier }) // 'email' key is used in backend for identifier
        });
        
        if (res.demoOtp) {
            Swal.fire({ icon: 'info', title: 'Demo OTP', html: `Your OTP is: <strong>${res.demoOtp}</strong><br><small>(This is a demo OTP because SMTP is not configured in the backend)</small>` });
            if (otpEl) otpEl.value = res.demoOtp;
        } else {
            Swal.fire({ icon: 'success', title: 'OTP Sent', text: 'Please check your email inbox for the OTP.', timer: 3000, showConfirmButton: false });
        }
    } catch (error) {
        Swal.fire({ icon: 'error', title: 'OTP Error', text: error.message });
    } finally {
        btnEl.disabled = false;
        btnEl.textContent = originalText;
    }
}

// Send OTP for Login
document.getElementById('sendLoginOtpBtn')?.addEventListener('click', () => handleSendOtp('login', document.getElementById('identifier'), document.getElementById('sendLoginOtpBtn'), document.getElementById('loginOtp')));

// Signup Form
document.getElementById('signupForm')?.addEventListener('submit', async event => {
    event.preventDefault();
    try {
        const data = await API.request('/auth/signup', { method: 'POST', body: JSON.stringify({ fullName: document.getElementById('fullName').value.trim(), email: document.getElementById('email').value.trim(), phone: document.getElementById('phone').value.trim(), otp: document.getElementById('otp').value.trim(), password: document.getElementById('password').value }) });
        handleAuthSuccess(data);
    } catch (error) {
        showAuthError(error.message);
    }
});

// Send OTP for Signup
document.getElementById('sendSignupOtpBtn')?.addEventListener('click', () => handleSendOtp('signup', document.getElementById('email'), document.getElementById('sendSignupOtpBtn'), document.getElementById('otp')));

// Send OTP for Forgot Password
document.getElementById('sendOtpBtn')?.addEventListener('click', () => handleSendOtp('forgot_password', document.getElementById('forgotIdentifier'), document.getElementById('sendOtpBtn'), document.getElementById('forgotOtp')));

// Reset Password Verification & Save
document.getElementById('resetBtn')?.addEventListener('click', async () => {
    const email = document.getElementById('forgotIdentifier').value.trim();
    const otp = document.getElementById('forgotOtp').value.trim();
    
    if (!email || !otp) {
        Swal.fire({ icon: 'warning', title: 'Missing Information', text: 'Please enter both your email and the OTP code.' });
        return;
    }

    try {
        const newPassword = document.getElementById('forgotNewPassword').value;
        if (!newPassword || newPassword.length < 8) {
            Swal.fire({ icon: 'warning', title: 'Invalid Password', text: 'Please enter a new password with at least 8 characters.' });
            return;
        }

        const data = await API.request('/auth/forgot-password', {
            method: 'POST',
            body: JSON.stringify({
                identifier: email,
                otp: otp,
                newPassword: newPassword
            })
        });
        Swal.fire({ icon: 'success', title: 'Password Reset!', text: data.message, confirmButtonColor: '#f97316' });
        if (window.location.pathname.includes('forgot-password')) {
            window.location.href = '/pages/login.html';
        }
    } catch (error) {
        showAuthError(error.message);
    }
});

window.handleGoogleResponse = async function(response) {
    try {
        const data = await API.request('/auth/google', {
            method: 'POST',
            body: JSON.stringify({
                credential: response.credential
            })
        });
        handleAuthSuccess(data);
    } catch (error) {
        showAuthError(error.message);
    }
};

document.addEventListener('DOMContentLoaded', async () => {
    // Admin mode text updates
    if (isAdminMode()) {
        document.querySelector('h1') && (document.querySelector('h1').textContent = 'Admin login');
        const modeText = document.getElementById('loginModeText');
        if (modeText) {
            modeText.textContent = 'Use an admin account to open the control center.';
        }
    }

    // Initialize Google Button for all modes
    const wrapper = document.getElementById("googleButtonWrapper");
    if (wrapper) {
        let clientId = null;
        try {
            const googleConfig = await API.request('/auth/config/google');
            if (googleConfig?.clientId) {
                clientId = googleConfig.clientId;
            } else {
                throw new Error('Client ID not provided by backend.');
            }
        } catch (err) {
            console.error('Google Sign-In disabled:', err.message);
            wrapper.innerHTML = `<div class="alert alert-warning small p-2 text-center w-100">Google Sign-In is currently unavailable.</div>`;
            return; // Stop execution if config fails
        }

        const checkGoogle = setInterval(() => {
            if (typeof google !== 'undefined') {
                clearInterval(checkGoogle);
                google.accounts.id.initialize({
                    client_id: clientId,
                    callback: handleGoogleResponse
                });
                google.accounts.id.renderButton(wrapper, {
                    theme: "outline",
                    size: "large",
                    width: "100%"
                });
            }
        }, 100);

        setTimeout(() => {
            if (typeof google === 'undefined') {
                clearInterval(checkGoogle);
                wrapper.innerHTML = `<div class="alert alert-danger small p-2 text-center w-100">Could not load Google Sign-In.</div>`;
            }
        }, 5000);
    }
});
