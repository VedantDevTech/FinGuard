"use client";

import React from "react";
import { MotionConfig } from "framer-motion";
import { AiAdvisorDemoSection } from "./ai-advisor-demo-section";
import { BentoFeaturesSection } from "./bento-features-section";
import { CtaFooterSection } from "./cta-footer-section";
import { FaqSection } from "./faq-section";
import { FraudProtectionSection } from "./fraud-protection-section";
import { HeroSection } from "./hero-section";
import { InteractiveSimulatorSection } from "./interactive-simulator-section";
import { LandingNavbar } from "./landing-navbar";
import { ProductShowcaseSection } from "./product-showcase-section";
import { SavingsGrowthSection } from "./savings-growth-section";
import { SecurityPrivacySection } from "./security-privacy-section";

export function LandingPageView() {
  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen bg-white text-[#041335] overflow-x-clip">
        <LandingNavbar />
        <main>
          {/* 1. Premium Hero */}
          <HeroSection />
          {/* 2. Unified Financial Dashboard Showcase */}
          <ProductShowcaseSection />
          {/* 3. Intelligent Financial Management Features */}
          <BentoFeaturesSection />
          {/* 4. Safe-to-Spend Explanation */}
          <InteractiveSimulatorSection />
          {/* 5. Gemini-Powered Financial Advisor */}
          <AiAdvisorDemoSection />
          {/* 6. Fraud Detection & Financial Protection */}
          <FraudProtectionSection />
          {/* 7. Savings & Financial Growth */}
          <SavingsGrowthSection />
          {/* 8. Security, Privacy & About */}
          <SecurityPrivacySection />
          {/* 9. FAQ */}
          <FaqSection />
          {/* 10 & 11. Final Get Started CTA & Professional Footer */}
          <CtaFooterSection />
        </main>
      </div>
    </MotionConfig>
  );
}
