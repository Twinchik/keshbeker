import { App } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { parseNativeAuthLink } from './auth-link.mjs';

const base = new URL('.', location.href);
window.KESHBEKER_NATIVE = {
  redirect: 'keshbeker://auth',
  recoveryRedirect: 'keshbeker://auth/recovery',
  ocr: {
    script: new URL('vendor/tesseract/tesseract.min.js', base).href,
    workerPath: new URL('vendor/tesseract/worker.min.js', base).href,
    corePath: new URL('vendor/tesseract/core/', base).href.replace(/\/$/, ''),
  },
  async onAuthLink(callback) {
    if (!Capacitor.isNativePlatform()) return;
    const dispatch = ({ url }) => {
      const link = parseNativeAuthLink(url);
      if (link) callback(link);
    };
    await App.addListener('appUrlOpen', dispatch);
    const launch = await App.getLaunchUrl();
    if (launch) dispatch(launch);
  },
};
document.documentElement.dataset.native = '';
