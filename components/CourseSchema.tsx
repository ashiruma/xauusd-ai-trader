import React from 'react';
import { getAllLessons } from '@/lib/curriculum';
import { CURRICULUM_STAGES, CURRICULUM_TOTAL_LESSONS } from '@/lib/site-data';

function serializeJsonLd(data: unknown): string {
  return JSON.stringify(data)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026');
}

export default function CourseSchema() {
  const lessons = getAllLessons();
  const baseUrl = process.env.NEXT_PUBLIC_SITE_URL || 'https://www.velarion.co.ke';

  const schema = {
    '@context': 'https://schema.org',
    '@type': 'Course',
    name: 'Velarion Academy: Institutional Gold (XAU/USD) & Order Flow Curriculum (48-Lesson Track)',
    description:
      'The definitive institutional trading education curriculum specializing in Spot Gold (XAU/USD), Smart Money Concepts (SMC), ICT liquidity mechanics, Institutional Order Flow (Volume Profile, Liquidity Heatmaps, Delta/CVD, Footprint Clusters), and Net Gamma Exposure (GEX).',
    about: [
      'Spot Gold Trading',
      'XAU/USD Market Microstructure',
      'Institutional Order Flow',
      'Volume Profile and Auction Market Theory',
      'Footprint Charts and Delta Absorption',
      'Net Gamma Exposure (GEX)',
      'Smart Money Concepts',
      'ICT Liquidity Sweeps',
      'Photon Trading Frameworks',
    ],
    teaches: [
      'Spot Gold pip valuation and execution mechanics',
      'Institutional liquidity sweeps and fair value gaps in XAU/USD',
      'Volume Profile (POC, VAH/VAL, LVN) and Liquidity Heatmap interpretation',
      'Footprint Bid/Ask clusters, Big Trades Delta Divergence, and Net Gamma Exposure (GEX)',
      'London and New York session timing for Gold',
      'Strict 3% daily drawdown risk governor and position sizing',
    ],
    provider: {
      '@type': 'EducationalOrganization',
      name: 'Velarion Academy',
      sameAs: 'https://www.velarion.co.ke',
    },
    educationalLevel: 'Beginner to Advanced',
    isAccessibleForFree: true,
    hasCourseInstance: {
      '@type': 'CourseInstance',
      courseMode: 'Online',
      courseWorkload: 'PT26H',
    },
    numberOfCredits: CURRICULUM_TOTAL_LESSONS,
    syllabusSections: CURRICULUM_STAGES.map((stage) => ({
      '@type': 'Syllabus',
      name: `${stage.stageLabel}: ${stage.title} (Lessons ${stage.lessonStart}-${stage.lessonEnd})`,
      description: `${stage.understanding} Expected outcome: ${stage.expectedOutcome}`,
    })),
    hasPart: lessons.map((lesson) => ({
      '@type': 'Course',
      name: `Lesson ${lesson.globalNum}: ${lesson.title}`,
      description: lesson.summary,
      url: `${baseUrl}/academy/lesson-${lesson.globalNum}`,
    })),
  };

  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: serializeJsonLd(schema) }}
    />
  );
}
