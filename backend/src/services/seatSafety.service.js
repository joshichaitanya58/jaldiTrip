const HttpError = require('../utils/httpError');

const transportTypes = new Set(['flights', 'trains', 'buses']);

function parseDetails(details) {
    if (!details) return {};
    if (typeof details === 'object') return details;
    try {
        return JSON.parse(details);
    } catch (error) {
        return {};
    }
}

function serviceKey(type, details = {}) {
    return [
        type,
        details.id || '',
        details.name || '',
        details.provider || '',
        details.route || ''
    ].join('|').toLowerCase();
}

function parseSeat(seat) {
    const match = String(seat || '').trim().toUpperCase().match(/^([A-Z]?)(\d+)([A-Z])$/);
    if (!match) return null;
    return {
        deck: match[1] || '',
        row: Number(match[2]),
        col: match[3],
        raw: String(seat).trim().toUpperCase()
    };
}

function areAdjacentSeats(type, seatA, seatB) {
    const a = parseSeat(seatA);
    const b = parseSeat(seatB);
    if (!a || !b || a.deck !== b.deck || a.row !== b.row) return false;

    const diff = Math.abs(a.col.charCodeAt(0) - b.col.charCodeAt(0));
    if (diff !== 1) return false;

    const pair = [a.col, b.col].sort().join('');
    if ((type === 'flights' || type === 'trains') && pair === 'CD') return false;
    if (type === 'buses' && pair === 'BC') return false;
    return true;
}

function collectSeatManifest(rows, type, details) {
    const key = serviceKey(type, details);
    const looseNameOnly = details?.name && !details.id && !details.provider && !details.route;
    const manifest = [];

    rows.forEach(row => {
        const existingDetails = parseDetails(row.details);
        if (looseNameOnly) {
            if (String(existingDetails.name || '').toLowerCase() !== String(details.name).toLowerCase()) return;
        } else if (serviceKey(type, existingDetails) !== key) {
            return;
        }

        const passengers = Array.isArray(existingDetails.passengers) ? existingDetails.passengers : [];
        passengers.forEach(passenger => {
            if (!passenger.seat) return;
            manifest.push({
                seat: String(passenger.seat).trim().toUpperCase(),
                gender: String(passenger.gender || '').toUpperCase(),
                bookingId: row.id,
                status: row.status
            });
        });

        if (!passengers.length && existingDetails.seat) {
            String(existingDetails.seat)
                .split(',')
                .map(seat => seat.trim())
                .filter(Boolean)
                .forEach(seat => manifest.push({
                    seat: seat.toUpperCase(),
                    gender: '',
                    bookingId: row.id,
                    status: row.status
                }));
        }
    });

    return manifest;
}

function deriveSeatStates(manifest, type) {
    const bookedSeats = new Set();
    const femaleSeats = new Set();
    const femaleReservedSeats = new Set();
    const blockedSeats = new Set();

    manifest.forEach(item => {
        bookedSeats.add(item.seat);
        if (item.gender === 'F') femaleSeats.add(item.seat);
    });

    femaleSeats.forEach(femaleSeat => {
        const parsed = parseSeat(femaleSeat);
        if (!parsed) return;
        ['-1', '1'].forEach(offset => {
            const col = String.fromCharCode(parsed.col.charCodeAt(0) + Number(offset));
            const candidate = `${parsed.deck}${parsed.row}${col}`;
            if (areAdjacentSeats(type, femaleSeat, candidate) && !bookedSeats.has(candidate)) {
                femaleReservedSeats.add(candidate);
            }
        });
    });

    manifest
        .filter(item => item.status === 'blocked')
        .forEach(item => blockedSeats.add(item.seat));

    return {
        bookedSeats: Array.from(bookedSeats),
        femaleSeats: Array.from(femaleSeats),
        femaleReservedSeats: Array.from(femaleReservedSeats),
        blockedSeats: Array.from(blockedSeats)
    };
}

function validateFemaleAdjacency({ type, details, existingRows }) {
    if (!transportTypes.has(type) || !Array.isArray(details?.passengers)) return;

    const manifest = collectSeatManifest(existingRows, type, details);
    const requestedPassengers = details.passengers
        .filter(passenger => passenger.seat)
        .map(passenger => ({
            seat: String(passenger.seat).trim().toUpperCase(),
            gender: String(passenger.gender || '').toUpperCase()
        }));

    const requestedSeats = new Set();
    requestedPassengers.forEach(passenger => {
        if (requestedSeats.has(passenger.seat)) {
            throw new HttpError(409, `Seat ${passenger.seat} is selected more than once.`);
        }
        requestedSeats.add(passenger.seat);
    });

    for (const passenger of requestedPassengers) {
        const occupied = manifest.find(item => item.seat === passenger.seat);
        if (occupied) {
            throw new HttpError(409, `Seat ${passenger.seat} is already booked.`);
        }

        for (const existing of manifest) {
            if (!areAdjacentSeats(type, passenger.seat, existing.seat)) continue;

            const passengerIsFemale = passenger.gender === 'F';
            const passengerIsMale = passenger.gender === 'M';
            const existingIsFemale = existing.gender === 'F';
            const existingIsMale = existing.gender === 'M';

            if ((passengerIsMale && existingIsFemale) || (passengerIsFemale && existingIsMale)) {
                throw new HttpError(
                    409,
                    `Seat ${passenger.seat} cannot be booked next to ${existing.seat} because of the female passenger safety rule. Select adjacent seats in the same booking/group only.`
                );
            }
        }
    }
}

module.exports = {
    parseDetails,
    serviceKey,
    areAdjacentSeats,
    collectSeatManifest,
    deriveSeatStates,
    validateFemaleAdjacency
};
