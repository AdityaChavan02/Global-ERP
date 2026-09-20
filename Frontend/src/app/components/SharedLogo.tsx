import React from "react";
import logoImg from "../../imports/image-16.png"; // same logo used in onboarding modal

export const SharedLogo: React.FC = () => (
  <div className="w-14 h-14 rounded-full border-2 border-border flex items-center justify-center shrink-0">
    <img src={logoImg} alt="logo" className="max-w-full max-h-full object-contain" />
  </div>
);
