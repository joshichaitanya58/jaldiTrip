/**
 * JaldiTrip 3D Dynamic Card Tilt Effect
 * Tracks the mouse pointer and rotates the card along X and Y axes
 * to create an interactive 3D perspective effect.
 */
document.addEventListener('DOMContentLoaded', () => {
    const initTilt = () => {
        const tiltElements = document.querySelectorAll('.tilt-card-dynamic');
        
        tiltElements.forEach(card => {
            if (card.dataset.tiltInitialized) return;
            card.dataset.tiltInitialized = 'true';

            // Apply required base styles inline to ensure proper 3D rendering
            card.style.transformStyle = 'preserve-3d';
            card.style.transition = 'transform 0.25s cubic-bezier(0.25, 0.46, 0.45, 0.94), box-shadow 0.25s ease';
            
            card.addEventListener('mousemove', e => {
                const rect = card.getBoundingClientRect();
                const x = e.clientX - rect.left; // X position inside card
                const y = e.clientY - rect.top;  // Y position inside card
                
                const centerX = rect.width / 2;
                const centerY = rect.height / 2;
                
                // Calculate rotation (max 10 degrees tilt)
                const rotateX = ((centerY - y) / centerY) * 10;
                const rotateY = ((x - centerX) / centerX) * 10;
                
                card.style.transform = `perspective(1000px) rotateX(${rotateX}deg) rotateY(${rotateY}deg) translateY(-8px) scale(1.02)`;
                card.style.boxShadow = '0 25px 50px rgba(255, 94, 20, 0.25)';
                
                // Add depth to inner elements if they have data-tilt-depth attribute
                const innerElements = card.querySelectorAll('[data-tilt-depth]');
                innerElements.forEach(el => {
                    const depth = el.getAttribute('data-tilt-depth') || '20';
                    el.style.transform = `translateZ(${depth}px)`;
                    el.style.transition = 'transform 0.1s ease';
                });
            });
            
            card.addEventListener('mouseleave', () => {
                card.style.transform = 'perspective(1000px) rotateX(0deg) rotateY(0deg) translateY(0) scale(1)';
                card.style.boxShadow = '';
                
                const innerElements = card.querySelectorAll('[data-tilt-depth]');
                innerElements.forEach(el => {
                    el.style.transform = 'translateZ(0)';
                });
            });
        });
    };

    // Initialize tilt on load
    initTilt();

    // Re-initialize if elements are added dynamically
    const observer = new MutationObserver(() => {
        initTilt();
    });
    
    const resultsContainer = document.getElementById('results');
    if (resultsContainer) {
        observer.observe(resultsContainer, { childList: true });
    }
});
