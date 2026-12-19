"use client";

import React from "react";
import { MotionConfig } from "framer-motion";
import { AiAdvisorDemoSection } from "./ai-advisor-demo-section";
import { BentoFeaturesSection } from "./bento-features-section";
import { CtaFooterSection } from "./cta-footer-section";
import { FaqSection } from "./faq-section";
import { FraudProtectionSection } from "./fraud-protection-section";
import { HeroSection } from "./hero-section";
import { HowItWorksSection } from "./how-it-works-section";
import { InteractiveSimulatorSection } from "./interactive-simulator-section";
import { LandingNavbar } from "./landing-navbar";
import { ProductShowcaseSection } from "./product-showcase-section";
import { SecurityPrivacySection } from "./security-privacy-section";

export function LandingPageView() {
  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen bg-white text-[#041335] overflow-x-clip">
        <LandingNavbar />
        <main>
          <HeroSection />
          <InteractiveSimulatorSection />
          <ProductShowcaseSection />
          <BentoFeaturesSection />
          <AiAdvisorDemoSection />
          <FraudProtectionSection />
          <HowItWorksSection />
          <SecurityPrivacySection />
          <FaqSection />
          <CtaFooterSection />
        </main>
      </div>
    </MotionConfig>
  );
}
