import type{Job,JobWithMatch,JobMatch,ScrapedJob,PipelineStatus,PipelineCounts,JobArtifact,TailoredResume,CoverLetter,ResumeProfile}from"@/types/job";import{isGuest,guestFetchJobsByStatus,guestFetchAllJobs,guestCounts,guestUpdateStatus,guestBulkUpdateStatus,guestUpdateNotes,guestDelete,guestDeleteMany,guestUpsertScraped,guestSaveMatch,guestFetchArtifacts,guestFetchArtifactsForJobs,guestSaveArtifact,guestTailorResume,guestCoverLetter}from"@/lib/guest";import{apiDelete,apiGet,apiPatch,apiPost}from"./client";import{recordAgentDocument}from"./documentRevisions";
export async function fetchJobs():Promise<JobWithMatch[]>{return isGuest()?guestFetchAllJobs():apiGet("/api/jobs")}
export async function fetchJobsByStatus(status:PipelineStatus|PipelineStatus[]):Promise<JobWithMatch[]>{if(isGuest())return guestFetchJobsByStatus(status);return apiGet(`/api/jobs?status=${(Array.isArray(status)?status:[status]).join(",")}`)}
export async function fetchPipelineCounts():Promise<PipelineCounts>{return isGuest()?guestCounts():apiGet("/api/jobs/counts")}
export async function upsertJobs(jobs:ScrapedJob[]){return isGuest()?guestUpsertScraped(jobs):apiPost<{newCount:number;existingCount:number}>("/api/jobs/upsert",{jobs})}
export async function deleteJob(id:string){if(isGuest())guestDelete(id);else await apiDelete(`/api/jobs/${id}`)}
export async function deleteJobs(ids:string[]){if(isGuest())guestDeleteMany(ids);else await apiDelete("/api/jobs",{jobIds:ids})}
export async function updateJobStatus(id:string,status:PipelineStatus){if(isGuest())guestUpdateStatus(id,status);else await apiPost(`/api/jobs/${id}/status`,{status})}
export async function bulkUpdateJobStatus(ids:string[],status:PipelineStatus){if(isGuest())guestBulkUpdateStatus(ids,status);else await apiPost("/api/jobs/status-bulk",{jobIds:ids,status})}
export async function updateJobNotes(id:string,notes:string){if(isGuest())guestUpdateNotes(id,notes);else await apiPatch(`/api/jobs/${id}/notes`,{notes})}
export async function saveJobMatch(match:Omit<JobMatch,"id"|"scored_at">){if(isGuest())return guestSaveMatch(match);return apiPost<JobMatch>(`/api/jobs/${match.job_id}/match`,match)}
export async function fetchJobArtifacts(id:string){return isGuest()?guestFetchArtifacts(id):apiGet<JobArtifact[]>(`/api/jobs/${id}/artifacts`)}
export async function fetchArtifactsForJobs(ids:string[]){if(!ids.length)return[];return isGuest()?guestFetchArtifactsForJobs(ids):apiGet<JobArtifact[]>(`/api/artifacts?jobIds=${ids.map(encodeURIComponent).join(",")}`)}
export async function saveJobArtifact(a:Omit<JobArtifact,"id"|"created_at">){if(isGuest())return guestSaveArtifact(a);return apiPost<JobArtifact>(`/api/jobs/${a.job_id}/artifacts`,a)}
export async function generateTailoredResume(job:Job,profile:ResumeProfile,matchScore:number){if(isGuest())return guestTailorResume(job as JobWithMatch);const data=await apiPost<TailoredResume>(`/api/jobs/${job.id}/tailor-resume`,{job,profile,match_score:matchScore});await recordAgentDocument(job.id,"resume",data,"resume_tailor/1.0");return data}
export async function generateCoverLetter(job:Job,profile:ResumeProfile,matchScore:number,tailoredHighlights?:string[]){if(isGuest())return guestCoverLetter(job as JobWithMatch);const data=await apiPost<CoverLetter>(`/api/jobs/${job.id}/cover-letter`,{job,profile,match_score:matchScore,tailored_highlights:tailoredHighlights});await recordAgentDocument(job.id,"cover_letter",data,"cover_letter/1.0");return data}

export interface ApplicationEvent { id: string; event_type: "status_change" | "note" | "followed_up" | "follow_up_scheduled" | string; note: string | null; created_at: string }
export const updateJobTracking = (id: string, patch: { applied_at?: string | null; follow_up_at?: string | null }) =>
  apiPatch<{ id: string; applied_at: string | null; follow_up_at: string | null }>(`/api/jobs/${id}/tracking`, patch);
export const fetchApplicationEvents = (id: string) => apiGet<ApplicationEvent[]>(`/api/jobs/${id}/events`);
export const addApplicationNote = (id: string, note: string) => apiPost<ApplicationEvent[]>(`/api/jobs/${id}/events`, { note });
export const markFollowUpDone = (id: string, body: { note?: string; next_follow_up_at?: string | null } = {}) =>
  apiPost<{ ok: true; follow_up_at: string | null }>(`/api/jobs/${id}/follow-up-done`, body);
