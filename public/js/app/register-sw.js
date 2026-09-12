if ('serviceWorker' in navigator) {
  window.addEventListener('load', function () {
    navigator.serviceWorker.register('/service-worker.js').catch(function (err) {
      console.warn('Service worker registration failed:', err);
    });
  });

  navigator.serviceWorker.addEventListener('message', function (event) {
    if (event.data && event.data.type === 'SW_ACTIVATED') {
      console.info('Service worker activated. New version is ready.');
    }
  });
}
