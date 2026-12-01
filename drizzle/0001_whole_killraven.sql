CREATE TABLE `answer_evaluations` (
	`id` varchar(36) NOT NULL,
	`turnId` varchar(36) NOT NULL,
	`sessionId` varchar(36) NOT NULL,
	`rubricVersion` varchar(40) NOT NULL,
	`evaluationModel` varchar(100) NOT NULL,
	`dimensionResults` json NOT NULL,
	`conceptsDemonstrated` json,
	`conceptsMissing` json,
	`answerSummary` text,
	`uncertaintyFlags` json,
	`nextActionType` varchar(30),
	`nextActionRationale` text,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `answer_evaluations_id` PRIMARY KEY(`id`),
	CONSTRAINT `answer_eval_turn_uq` UNIQUE(`turnId`)
);
--> statement-breakpoint
CREATE TABLE `candidate_facts` (
	`id` varchar(36) NOT NULL,
	`candidateId` varchar(36) NOT NULL,
	`resumeId` varchar(36),
	`projectId` varchar(36),
	`sourceId` varchar(36),
	`factType` varchar(50) NOT NULL,
	`subject` varchar(200) NOT NULL,
	`factText` text NOT NULL,
	`sourceType` varchar(30) NOT NULL,
	`sourceLocator` json,
	`confidence` decimal(4,3),
	`reviewStatus` varchar(20) NOT NULL DEFAULT 'unreviewed',
	`extractorVersion` varchar(60) NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `candidate_facts_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `candidate_profiles` (
	`id` varchar(36) NOT NULL,
	`userId` int NOT NULL,
	`displayName` varchar(160) NOT NULL,
	`headline` varchar(240),
	`locationText` varchar(160),
	`careerBackground` text,
	`skills` json,
	`goals` text,
	`interviewPreferences` json,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `candidate_profiles_id` PRIMARY KEY(`id`),
	CONSTRAINT `candidate_profiles_user_uq` UNIQUE(`userId`)
);
--> statement-breakpoint
CREATE TABLE `candidate_projects` (
	`id` varchar(36) NOT NULL,
	`candidateId` varchar(36) NOT NULL,
	`resumeId` varchar(36),
	`name` varchar(200) NOT NULL,
	`summary` text NOT NULL,
	`technologies` json,
	`candidateContribution` text,
	`status` varchar(20) NOT NULL DEFAULT 'unreviewed',
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `candidate_projects_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `consent_records` (
	`id` varchar(36) NOT NULL,
	`userId` int NOT NULL,
	`consentType` varchar(40) NOT NULL,
	`status` varchar(20) NOT NULL,
	`policyVersion` varchar(40) NOT NULL,
	`grantedAt` timestamp NOT NULL DEFAULT (now()),
	`revokedAt` timestamp,
	`metadataJson` json,
	CONSTRAINT `consent_records_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `interview_blueprints` (
	`id` varchar(36) NOT NULL,
	`sessionId` varchar(36) NOT NULL,
	`planJson` json NOT NULL,
	`plannerModel` varchar(100) NOT NULL,
	`plannerVersion` varchar(60) NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `interview_blueprints_id` PRIMARY KEY(`id`),
	CONSTRAINT `blueprint_session_uq` UNIQUE(`sessionId`)
);
--> statement-breakpoint
CREATE TABLE `interview_context_snapshots` (
	`id` varchar(36) NOT NULL,
	`sessionId` varchar(36) NOT NULL,
	`candidateContextJson` json NOT NULL,
	`jobContextJson` json NOT NULL,
	`sourceRevisionMap` json,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `interview_context_snapshots_id` PRIMARY KEY(`id`),
	CONSTRAINT `context_snapshot_session_uq` UNIQUE(`sessionId`)
);
--> statement-breakpoint
CREATE TABLE `interview_reports` (
	`id` varchar(36) NOT NULL,
	`sessionId` varchar(36) NOT NULL,
	`reportVersion` int NOT NULL DEFAULT 1,
	`status` varchar(20) NOT NULL DEFAULT 'queued',
	`dimensionScores` json,
	`deliveryMetrics` json,
	`overallSummary` text,
	`coverageJson` json,
	`evaluatorVersion` varchar(60),
	`generationError` text,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `interview_reports_id` PRIMARY KEY(`id`),
	CONSTRAINT `reports_session_uq` UNIQUE(`sessionId`)
);
--> statement-breakpoint
CREATE TABLE `interview_sessions` (
	`id` varchar(36) NOT NULL,
	`userId` int NOT NULL,
	`resumeId` varchar(36) NOT NULL,
	`jobProfileId` varchar(36) NOT NULL,
	`durationSeconds` int NOT NULL,
	`interviewType` varchar(30) NOT NULL DEFAULT 'mixed',
	`focusAreas` json,
	`status` varchar(20) NOT NULL DEFAULT 'draft',
	`preparationError` text,
	`startedAt` timestamp,
	`endedAt` timestamp,
	`remainingTimeSeconds` int,
	`contextVersion` varchar(40) NOT NULL DEFAULT 'ctx-v1',
	`modelVersion` varchar(100),
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `interview_sessions_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `interview_turns` (
	`id` varchar(36) NOT NULL,
	`sessionId` varchar(36) NOT NULL,
	`turnIndex` int NOT NULL,
	`speaker` varchar(20) NOT NULL,
	`turnType` varchar(30) NOT NULL,
	`text` text NOT NULL,
	`competencyId` varchar(64),
	`audioObjectKey` text,
	`transcriptionConfidence` decimal(4,3),
	`sttProvider` varchar(60),
	`sttModel` varchar(60),
	`answerDurationMs` int,
	`startedAt` timestamp,
	`completedAt` timestamp NOT NULL DEFAULT (now()),
	`metadataJson` json,
	CONSTRAINT `interview_turns_id` PRIMARY KEY(`id`),
	CONSTRAINT `turns_session_index_uq` UNIQUE(`sessionId`,`turnIndex`)
);
--> statement-breakpoint
CREATE TABLE `job_competencies` (
	`id` varchar(36) NOT NULL,
	`jobProfileId` varchar(36) NOT NULL,
	`name` varchar(200) NOT NULL,
	`category` varchar(40) NOT NULL,
	`priority` smallint NOT NULL,
	`evidenceExcerpt` text,
	`expectedDepth` varchar(30) NOT NULL DEFAULT 'unknown',
	`evidenceStatus` varchar(20) NOT NULL DEFAULT 'unknown',
	`evidenceSummary` text,
	`sortOrder` int NOT NULL DEFAULT 0,
	CONSTRAINT `job_competencies_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `job_profiles` (
	`id` varchar(36) NOT NULL,
	`userId` int NOT NULL,
	`companyName` varchar(200) NOT NULL,
	`jobTitle` varchar(200) NOT NULL,
	`seniority` varchar(40) NOT NULL DEFAULT 'unknown',
	`jobDescription` text NOT NULL,
	`descriptionHash` varchar(64) NOT NULL,
	`parsedProfile` json,
	`parserVersion` varchar(60),
	`parseStatus` varchar(20) NOT NULL DEFAULT 'queued',
	`parseError` text,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `job_profiles_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `project_sources` (
	`id` varchar(36) NOT NULL,
	`projectId` varchar(36) NOT NULL,
	`sourceType` varchar(20) NOT NULL,
	`canonicalUrl` text NOT NULL,
	`accessMode` varchar(20) NOT NULL DEFAULT 'public',
	`status` varchar(20) NOT NULL DEFAULT 'active',
	`analysisStatus` varchar(20) NOT NULL DEFAULT 'queued',
	`analysisSummary` text,
	`analysisFacts` json,
	`analysisError` text,
	`analyzedRevision` varchar(120),
	`analyzerVersion` varchar(60),
	`analyzedAt` timestamp,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `project_sources_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `report_findings` (
	`id` varchar(36) NOT NULL,
	`reportId` varchar(36) NOT NULL,
	`category` varchar(40) NOT NULL,
	`title` varchar(240) NOT NULL,
	`detail` text NOT NULL,
	`supportingTurnIds` json,
	`practiceAction` text,
	`sortOrder` int NOT NULL DEFAULT 0,
	CONSTRAINT `report_findings_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `resumes` (
	`id` varchar(36) NOT NULL,
	`candidateId` varchar(36) NOT NULL,
	`fileObjectKey` text NOT NULL,
	`originalFilename` varchar(255) NOT NULL,
	`mimeType` varchar(120) NOT NULL,
	`fileSize` int NOT NULL,
	`fileSha256` varchar(64) NOT NULL,
	`versionLabel` varchar(80) NOT NULL,
	`isActive` boolean NOT NULL DEFAULT false,
	`extractionStatus` varchar(20) NOT NULL DEFAULT 'queued',
	`extractionError` text,
	`extractedText` text,
	`pageCount` int,
	`parserVersion` varchar(60) NOT NULL DEFAULT 'resume-v1',
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `resumes_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `source_snapshots` (
	`id` varchar(36) NOT NULL,
	`sourceId` varchar(36) NOT NULL,
	`revision` varchar(120) NOT NULL,
	`snapshotKey` text,
	`analysisStatus` varchar(20) NOT NULL DEFAULT 'succeeded',
	`analyzerVersion` varchar(60) NOT NULL,
	`summary` text,
	`analyzedAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `source_snapshots_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE INDEX `answer_eval_session_idx` ON `answer_evaluations` (`sessionId`);--> statement-breakpoint
CREATE INDEX `candidate_facts_candidate_idx` ON `candidate_facts` (`candidateId`);--> statement-breakpoint
CREATE INDEX `candidate_facts_resume_idx` ON `candidate_facts` (`resumeId`);--> statement-breakpoint
CREATE INDEX `candidate_projects_candidate_idx` ON `candidate_projects` (`candidateId`);--> statement-breakpoint
CREATE INDEX `consent_user_idx` ON `consent_records` (`userId`);--> statement-breakpoint
CREATE INDEX `sessions_user_idx` ON `interview_sessions` (`userId`);--> statement-breakpoint
CREATE INDEX `sessions_status_idx` ON `interview_sessions` (`status`);--> statement-breakpoint
CREATE INDEX `turns_session_idx` ON `interview_turns` (`sessionId`);--> statement-breakpoint
CREATE INDEX `job_competencies_job_idx` ON `job_competencies` (`jobProfileId`);--> statement-breakpoint
CREATE INDEX `job_profiles_user_idx` ON `job_profiles` (`userId`);--> statement-breakpoint
CREATE INDEX `project_sources_project_idx` ON `project_sources` (`projectId`);--> statement-breakpoint
CREATE INDEX `findings_report_idx` ON `report_findings` (`reportId`);--> statement-breakpoint
CREATE INDEX `resumes_candidate_idx` ON `resumes` (`candidateId`);--> statement-breakpoint
CREATE INDEX `resumes_sha_idx` ON `resumes` (`fileSha256`);--> statement-breakpoint
CREATE INDEX `source_snapshots_source_idx` ON `source_snapshots` (`sourceId`);