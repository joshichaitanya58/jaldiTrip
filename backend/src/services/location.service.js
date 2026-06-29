const fs = require('fs').promises;
const path = require('path');
const logger = require('../utils/logger');

const LOCATIONS_FILE = path.join(__dirname, '../../data/locations.json');
const legacyCitiesFile = path.join(__dirname, '../../data/cities.json');

const fallbackLocations = {
    flights: [
        { city: 'Delhi', code: 'DEL', location: 'Indira Gandhi International Airport', kind: 'airport' },
        { city: 'Mumbai', code: 'BOM', location: 'Chhatrapati Shivaji Maharaj International Airport', kind: 'airport' },
        { city: 'Bengaluru', code: 'BLR', location: 'Kempegowda International Airport', kind: 'airport' },
        { city: 'Hyderabad', code: 'HYD', location: 'Rajiv Gandhi International Airport', kind: 'airport' },
        { city: 'Chennai', code: 'MAA', location: 'Chennai International Airport', kind: 'airport' },
        { city: 'Kolkata', code: 'CCU', location: 'Netaji Subhas Chandra Bose International Airport', kind: 'airport' },
        { city: 'Pune', code: 'PNQ', location: 'Pune Airport', kind: 'airport' },
        { city: 'Goa', code: 'GOX', location: 'Manohar International Airport', kind: 'airport' },
        { city: 'Jaipur', code: 'JAI', location: 'Jaipur International Airport', kind: 'airport' }
    ],
    trains: [
        { city: 'New Delhi', code: 'NDLS', location: 'New Delhi Railway Station', kind: 'railway_station' },
        { city: 'Mumbai Central', code: 'MMCT', location: 'Mumbai Central Railway Station', kind: 'railway_station' },
        { city: 'Bengaluru', code: 'SBC', location: 'KSR Bengaluru City Junction', kind: 'railway_station' },
        { city: 'Hyderabad', code: 'HYB', location: 'Hyderabad Deccan Nampally', kind: 'railway_station' },
        { city: 'Chennai', code: 'MAS', location: 'MGR Chennai Central', kind: 'railway_station' },
        { city: 'Kolkata', code: 'HWH', location: 'Howrah Junction', kind: 'railway_station' },
        { city: 'Pune', code: 'PUNE', location: 'Pune Junction', kind: 'railway_station' },
        { city: 'Ahmedabad', code: 'ADI', location: 'Ahmedabad Junction', kind: 'railway_station' },
        { city: 'Jaipur', code: 'JP', location: 'Jaipur Junction', kind: 'railway_station' }
    ],
    buses: [
        { city: 'Delhi', code: 'DEL-ISBT', location: 'Kashmere Gate ISBT', kind: 'bus_terminal' },
        { city: 'Mumbai', code: 'MUM-BCT', location: 'Mumbai Central Bus Terminal', kind: 'bus_terminal' },
        { city: 'Bengaluru', code: 'BLR-MJST', location: 'Kempegowda Bus Station Majestic', kind: 'bus_terminal' },
        { city: 'Hyderabad', code: 'HYD-MGBS', location: 'Mahatma Gandhi Bus Station', kind: 'bus_terminal' },
        { city: 'Chennai', code: 'CHN-CMBT', location: 'Chennai Mofussil Bus Terminus', kind: 'bus_terminal' },
        { city: 'Pune', code: 'PUNE-SWG', location: 'Swargate Bus Stand', kind: 'bus_terminal' },
        { city: 'Goa', code: 'GOA-PNJ', location: 'Panaji Kadamba Bus Stand', kind: 'bus_terminal' },
        { city: 'Jaipur', code: 'JAI-SND', location: 'Sindhi Camp Bus Stand', kind: 'bus_terminal' },
        { city: 'Ahmedabad', code: 'AMD-GITA', location: 'Gita Mandir Bus Terminal', kind: 'bus_terminal' }
    ],
    hotels: [
        { city: 'Delhi', code: 'DEL-HOTELS', location: 'Delhi NCR', kind: 'city' },
        { city: 'Mumbai', code: 'MUM-HOTELS', location: 'Mumbai', kind: 'city' },
        { city: 'Bengaluru', code: 'BLR-HOTELS', location: 'Bengaluru', kind: 'city' },
        { city: 'Goa', code: 'GOA-HOTELS', location: 'Goa', kind: 'city' },
        { city: 'Jaipur', code: 'JAI-HOTELS', location: 'Jaipur', kind: 'city' },
        { city: 'Kerala', code: 'KER-HOTELS', location: 'Kerala', kind: 'city' }
    ],
    packages: [
        { city: 'Goa', code: 'PK-GOA', location: 'Beach holidays', kind: 'destination' },
        { city: 'Kerala', code: 'PK-KERALA', location: 'Backwater circuit', kind: 'destination' },
        { city: 'Jaipur', code: 'PK-JAIPUR', location: 'Heritage escape', kind: 'destination' },
        { city: 'Manali', code: 'PK-MANALI', location: 'Mountain getaway', kind: 'destination' },
        { city: 'Dubai', code: 'PK-DUBAI', location: 'International package', kind: 'destination' },
        { city: 'Singapore', code: 'PK-SINGAPORE', location: 'Family holiday', kind: 'destination' }
    ]
};

function normalizeList(type, list = []) {
    return list
        .map(item => ({
            city: item.city || item.name || '',
            code: item.code || item.iata || item.stationCode || item.id || '',
            location: item.location || item.airport || item.terminal || item.address || '',
            kind: item.kind || (
                type === 'flights' ? 'airport' :
                type === 'trains' ? 'railway_station' :
                type === 'buses' ? 'bus_terminal' :
                type === 'packages' ? 'destination' : 'city'
            )
        }))
        .filter(item => item.city && item.code);
}

async function readLocationsFile() {
    try {
        const raw = await fs.readFile(LOCATIONS_FILE, 'utf8');
        const parsed = JSON.parse(raw);
        return parsed.data || parsed;
    } catch (error) {
        return null;
    }
}

async function migrateLegacyIfNeeded() {
    try {
        const raw = await fs.readFile(legacyCitiesFile, 'utf8');
        const parsed = JSON.parse(raw);
        const legacy = parsed.data || {};
        const flights = normalizeList('flights', legacy.flights || []);
        if (flights.length) {
            return {
                ...fallbackLocations,
                flights
            };
        }
    } catch (error) {
        logger.warn('Legacy city migration skipped', { message: error.message });
    }
    return fallbackLocations;
}

async function getAllLocations() {
    const stored = await readLocationsFile();
    const source = stored || await migrateLegacyIfNeeded();
    return Object.keys(fallbackLocations).reduce((out, type) => {
        const normalized = normalizeList(type, source[type] || fallbackLocations[type]);
        out[type] = normalized.length ? normalized : fallbackLocations[type];
        return out;
    }, {});
}

async function getLocationsByType(type) {
    const all = await getAllLocations();
    return all[type] || [];
}

module.exports = {
    getAllLocations,
    getLocationsByType,
    fallbackLocations
};
