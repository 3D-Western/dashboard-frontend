'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { useLocalTime } from '@/hooks/useLocalTime';
import { Routes } from '@/lib/routes';
import { cn } from '@/lib/utils';
import { JobDetail } from '@/types/jobs';
import { JOB_STAGES, TONE_CLASSES } from '../../lib/job-stages';
import { JobRowMenu } from '../../components/JobRowMenu';

export function JobDetailHeader({ job }: { job: JobDetail }) {
  const router = useRouter();
  const stage = JOB_STAGES[job.status];
  const tone = TONE_CLASSES[stage?.tone ?? 'gray'];
  const createdSource = job.dateSubmitted || job.jobPlaced;
  const createdAt = useLocalTime(createdSource, 'MMM d, yyyy');

  return (
    <div>
      <Link
        href={Routes.jobs.home}
        className="inline-flex min-h-11 items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground fine:min-h-0"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        3D printing
      </Link>

      <div className="mt-4 flex items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="flex flex-wrap items-center gap-x-2.5 gap-y-2 text-xs leading-none">
            <span className={cn('inline-flex items-center gap-1.5 eyebrow', tone.text)}>
              <span aria-hidden="true" className={cn('size-1.5 rounded-full', tone.bar)} />
              {stage?.label ?? job.status}
            </span>
            {/* Dot and date stay together so a wrap never leaves the dot dangling. No date, no dot */}
            {createdSource && createdAt && (
              <span className="inline-flex items-center gap-2.5 text-muted-foreground">
                <span aria-hidden="true">·</span>
                <span className="eyebrow">Created {createdAt}</span>
              </span>
            )}
          </p>
          <h1 className="mt-2 text-3xl font-bold break-words">{job.name}</h1>
        </div>
        <JobRowMenu job={job} onDeleted={() => router.push(Routes.jobs.home)} />
      </div>
    </div>
  );
}
