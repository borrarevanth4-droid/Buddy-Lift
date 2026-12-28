// Fills jobs.skillKeys (and the skill/experience fields) for jobs saved before the skill index,
// using the same extraction the app uses when a job is posted (lib/extract.js, no AI).
//
//   npm run backfill:skills            preview only: prints what would change, writes nothing
//   npm run backfill:skills -- --apply write the changes
//
// Jobs with stored skills keep them (canonicalised); jobs with none are read from their title and
// description. Safe to run more than once.
import prisma from '@/lib/db';
import { canonicalList, extractJobRequirements } from '@/lib/extract';
import { jobSkillFields } from '@/lib/jobs';
import { toList } from '@/lib/skills';

const apply = process.argv.includes('--apply');
const jobs = await prisma.job.findMany({
  select: { id: true, title: true, jobDescription: true, experienceRange: true, skillsRequired: true, tags: true, minExperience: true, skillKeys: true },
});

let changed = 0;
for (const job of jobs) {
  const required = canonicalList(toList(job.skillsRequired));
  const all = canonicalList(toList(job.tags));
  const extracted = extractJobRequirements({ title: job.title, description: job.jobDescription, experienceRange: job.experienceRange });
  const reqs = required.length || all.length
    ? { required, preferred: all.filter((s) => !required.includes(s)), minYears: job.minExperience ?? extracted.minYears }
    : extracted;
  const fields = jobSkillFields(reqs);
  if (JSON.stringify(fields.skillKeys) === JSON.stringify(job.skillKeys)) continue;
  changed++;
  console.log(`job ${job.id}: skillKeys [${job.skillKeys.join(', ')}] → [${fields.skillKeys.join(', ')}]`);
  if (apply) await prisma.job.update({ where: { id: job.id }, data: fields });
}
console.log(`${jobs.length} jobs checked, ${changed} ${apply ? 'updated' : 'would change (preview; add --apply to write)'}.`);
await prisma.$disconnect();
