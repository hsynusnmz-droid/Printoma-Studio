export const GOOGLE_FONTS = [
    { name: 'Inter', family: 'Inter', type: 'sans-serif' },
    { name: 'Roboto', family: 'Roboto', type: 'sans-serif' },
    { name: 'Open Sans', family: 'Open Sans', type: 'sans-serif' },
    { name: 'Montserrat', family: 'Montserrat', type: 'sans-serif' },
    { name: 'Lato', family: 'Lato', type: 'sans-serif' },
    { name: 'Oswald', family: 'Oswald', type: 'sans-serif' },
    { name: 'Bebas Neue', family: 'Bebas Neue', type: 'display' },
    { name: 'Anton', family: 'Anton', type: 'display' },
    { name: 'Pacifico', family: 'Pacifico', type: 'handwriting' },
    { name: 'Lobster', family: 'Lobster', type: 'display' },
    { name: 'Playfair Display', family: 'Playfair Display', type: 'serif' },
    { name: 'Merriweather', family: 'Merriweather', type: 'serif' },
    { name: 'Permanent Marker', family: 'Permanent Marker', type: 'handwriting' },
];

// Helper to generate Google Fonts URL
export const getGoogleFontsUrl = () => {
    const families = GOOGLE_FONTS.map(font =>
        font.family.replace(' ', '+') + ':wght@400;700'
    ).join('&family=');
    return `https://fonts.googleapis.com/css2?family=${families}&display=swap`;
};
