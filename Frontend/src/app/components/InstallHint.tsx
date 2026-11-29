/** On a phone browser, says how to open the app without the browser's bars. Hidden once it is on the home screen. */
export default function InstallHint() {
  const standalone = window.matchMedia("(display-mode: standalone), (display-mode: fullscreen)").matches || (navigator as { standalone?: boolean }).standalone === true;
  const phone = window.matchMedia("(max-width: 767px)").matches;
  if (standalone || !phone) return null;
  const apple = /iphone|ipad|ipod/i.test(navigator.userAgent);
  return (
    <p className="mt-5 text-center text-caption text-muted-foreground">
      {apple ? "For full screen: tap Share in Safari, then Add to Home Screen." : "For full screen: open the browser menu, then Install app."}
    </p>
  );
}
