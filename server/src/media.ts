export function getSkillThumbnail(slugOrId: string, category: string): string {
  const key = slugOrId.toLowerCase();
  if (key.includes('python') || key.includes('git')) {
    return '/images/skill-coding.jpg';
  }
  if (key.includes('ml') || key.includes('machine')) {
    return '/images/hero-study.jpg';
  }
  if (key.includes('sql') || key.includes('data') || key.includes('stats') || key.includes('react') || key.includes('css')) {
    return '/images/walk-code.jpg';
  }
  if (key.includes('figma') || key.includes('graphic')) {
    return '/images/walk-design.jpg';
  }
  if (key.includes('video') || key.includes('photo')) {
    return '/images/walk-video.jpg';
  }
  if (key.includes('speak') || key.includes('writing') || key.includes('pm') || key.includes('project')) {
    return '/images/skill-speaking.jpg';
  }

  const cat = category.toLowerCase();
  if (cat.includes('program')) return '/images/skill-coding.jpg';
  if (cat.includes('web') || cat.includes('data')) return '/images/walk-code.jpg';
  if (cat.includes('design')) return '/images/walk-design.jpg';
  if (cat.includes('media')) return '/images/walk-video.jpg';
  if (cat.includes('comm') || cat.includes('lead')) return '/images/skill-speaking.jpg';
  return '/images/hero-study.jpg';
}
