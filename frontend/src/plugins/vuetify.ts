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
          primary: '#4565c8',
          secondary: '#475467',
          success: '#15734f',
          warning: '#915506',
          error: '#bb302b',
          info: '#4565c8',
        },
      },
    },
  },
});
