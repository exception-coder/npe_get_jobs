import 'vuetify/styles';
import { createVuetify } from 'vuetify';
import { aliases, mdi } from 'vuetify/iconsets/mdi';

export const vuetify = createVuetify({
  icons: {
    defaultSet: 'mdi',
    aliases,
    sets: {
      mdi,
    },
  },
  theme: {
    defaultTheme: 'light',
    themes: {
      light: {
        dark: false,
        colors: {
          primary: '#008C50',
          secondary: '#102A30',
          success: '#00C875',
          warning: '#C88A2B',
          error: '#C7473E',
          info: '#00A862',
          background: '#F3F7F8',
          surface: '#FFFFFF',
        },
      },
    },
  },
});
