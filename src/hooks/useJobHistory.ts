import { useEffect, useState } from "react";
import { type JobHistoryEntry, jobHistoryService } from "../services/jobHistoryService";

export function useJobHistory() {
  const [jobs, setJobs] = useState<JobHistoryEntry[]>([]);

  useEffect(() => {
    const unsubscribe = jobHistoryService.subscribe(setJobs);
    return unsubscribe;
  }, []);

  return {
    jobs,
    getJob: (jobId: string) => jobHistoryService.getJob(jobId),
    clearHistory: () => jobHistoryService.clearHistory(),
    getStatistics: () => jobHistoryService.getStatistics(),
  };
}
