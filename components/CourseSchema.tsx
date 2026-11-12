import React from 'react';
import { getAllLessons } from '@/lib/curriculum';
import { CURRICULUM_STAGES, CURRICULUM_TOTAL_LESSONS } from '@/lib/site-data';

export default function CourseSchema() {
  const lessons = getAllLessons();
  const baseUrl = process.env.NEXT_PUBLIC_SITE_URL || 'https://www.velarion.co.ke';

  const schema = {
    '@context': 'https://schema.org',
    '@type': 'Course',
    name: 'Velarion Markets Forex Academy (40-Lesson Curriculum)',
    description:
      'Structured 40-lesson Forex education curriculum organized into five progressive stages covering market fundamentals, technical analysis, Smart Money Concepts, trading strategies, and risk psychology.',
    provider: {
      '@type': 'Organization',
      name: 'Velarion Markets',
      sameAs: 'https://one.justmarkets.link/a/tohstb0d83',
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
      dangerouslySetInnerHTML={{ __html: JSON.stringify(schema) }}
    />
  );
}
