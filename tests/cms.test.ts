import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_CMS_PAGE_SEEDS,
  resolveCmsPage,
  getCmsSection,
  type CmsPageId,
} from '../src/utils/cms';

test('all default CMS page seeds resolve cleanly with non-empty heroTitle and sections', () => {
  const pageIds = Object.keys(DEFAULT_CMS_PAGE_SEEDS) as CmsPageId[];
  assert.ok(pageIds.length > 0);
  for (const id of pageIds) {
    const resolved = resolveCmsPage(id);
    assert.equal(resolved.pageId, id);
    assert.ok(resolved.heroTitle.trim().length > 0, `Missing heroTitle for ${id}`);
    assert.ok(Array.isArray(resolved.sections) && resolved.sections.length > 0, `Missing sections for ${id}`);
  }
});

test('resolveCmsPage applies overrides without losing unmodified seed sections', () => {
  const seed = resolveCmsPage('contact');
  const firstSectionId = seed.sections[0].id;
  const overridden = resolveCmsPage('contact', {
    ...DEFAULT_CMS_PAGE_SEEDS.contact,
    pageId: 'contact',
    heroTitle: 'Custom Help Desk Title',
    updatedAt: '2026-06-01T00:00:00.000Z',
    updatedBy: 'admin',
  });
  assert.equal(overridden.heroTitle, 'Custom Help Desk Title');
  assert.equal(getCmsSection(overridden, firstSectionId).id, firstSectionId);
});
