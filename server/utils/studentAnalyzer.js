function toFiniteNumber(value) {
  if (value === null || value === void 0 || value === "") return null;
  const num = Number(value);
  return Number.isFinite(num) ? num : null;
}
function clampPct(value) {
  return Math.max(0, Math.min(100, Math.round(value)));
}
function classifyRisk(probability, settings) {
  if (typeof probability !== "number" || !Number.isFinite(probability)) {
    return {
      category: "unassessed",
      label: "Not Assessed",
      probabilityPct: null
    };
  }
  const pct = Math.round(probability * 1e3) / 10;
  if (pct >= settings.highRiskMin) {
    return { category: "high", label: "High Risk", probabilityPct: pct };
  }
  if (pct >= settings.mediumRiskMin) {
    return { category: "medium", label: "Medium Risk", probabilityPct: pct };
  }
  return { category: "low", label: "Low Risk", probabilityPct: pct };
}
function analyzeStudentPerformance(student, predictionsAsc, settings) {
  const latest = predictionsAsc.length > 0 ? predictionsAsc[predictionsAsc.length - 1] : null;
  const features = latest?.inputFeatures || {};
  const riskInfo = classifyRisk(latest?.probability, settings);
  const avgScore = latest ? toFiniteNumber(features.avg_score) ?? toFiniteNumber(latest.avgScore) ?? 0 : null;
  const weightedScore = latest ? toFiniteNumber(features.weighted_score) ?? 0 : null;
  const submissionsCount = latest ? toFiniteNumber(features.n_submitted) ?? 0 : null;
  const totalClicks = latest ? toFiniteNumber(features.total_clicks) ?? toFiniteNumber(latest.totalClicks) ?? 0 : null;
  const activeDays = latest ? toFiniteNumber(features.active_days) ?? 0 : null;
  const materialsViewed = latest ? toFiniteNumber(features.n_materials) ?? 0 : null;
  const recentClicks14d = latest ? toFiniteNumber(features.recent_clicks) ?? 0 : null;
  const previousAttempts = latest ? toFiniteNumber(features.num_of_prev_attempts) ?? 0 : null;
  const studiedCredits = latest ? toFiniteNumber(features.studied_credits) ?? 0 : null;
  const dateRegistration = latest ? toFiniteNumber(features.date_registration) : null;
  let attendancePct = null;
  let attendanceOrigin = "unmeasured";
  if (typeof student.attendancePercentage === "number" && Number.isFinite(student.attendancePercentage)) {
    attendancePct = Math.round(student.attendancePercentage * 10) / 10;
    attendanceOrigin = "measured";
  } else if (activeDays !== null) {
    attendancePct = clampPct(activeDays / 60 * 100);
    attendanceOrigin = "inferred";
  }
  const indicators = [];
  if (avgScore !== null) {
    const scoreStatus = avgScore < settings.minAssessmentScore ? "weak" : avgScore >= Math.min(90, settings.minAssessmentScore + 20) ? "strong" : "moderate";
    indicators.push({
      key: "assessment_score",
      label: "Assessment Average Score",
      value: avgScore,
      displayValue: `${avgScore.toFixed(1)} / 100`,
      progressPct: clampPct(avgScore),
      thresholdLabel: `Target >= ${settings.minAssessmentScore}%`,
      status: scoreStatus,
      dataOrigin: "measured",
      detail: scoreStatus === "weak" ? `Average assessment score (${avgScore.toFixed(1)}%) is below your configured minimum of ${settings.minAssessmentScore}%.` : scoreStatus === "strong" ? `Strong measured assessment performance at ${avgScore.toFixed(1)}% (weighted score: ${(weightedScore ?? 0).toFixed(1)}).` : `Assessment score (${avgScore.toFixed(1)}%) meets the minimum threshold of ${settings.minAssessmentScore}%.`
    });
  } else {
    indicators.push({
      key: "assessment_score",
      label: "Assessment Average Score",
      value: null,
      displayValue: "Not recorded",
      progressPct: 0,
      thresholdLabel: `Target >= ${settings.minAssessmentScore}%`,
      status: "unmeasured",
      dataOrigin: "measured",
      detail: "No OULAD assessment records have been linked or scored for this student yet."
    });
  }
  if (submissionsCount !== null) {
    const subStatus = submissionsCount < settings.minSubmissionsThreshold ? "weak" : submissionsCount >= Math.max(2, settings.minSubmissionsThreshold + 1) ? "strong" : "moderate";
    const subScaleMax = Math.max(4, settings.minSubmissionsThreshold * 3);
    indicators.push({
      key: "submissions",
      label: "Coursework Submissions (60-Day)",
      value: submissionsCount,
      displayValue: `${submissionsCount} submitted`,
      progressPct: clampPct(submissionsCount / subScaleMax * 100),
      thresholdLabel: `Minimum >= ${settings.minSubmissionsThreshold}`,
      status: subStatus,
      dataOrigin: "measured",
      detail: subStatus === "weak" ? `Only ${submissionsCount} coursework submission(s) recorded (minimum required: ${settings.minSubmissionsThreshold}).` : subStatus === "strong" ? `Consistent submission record with ${submissionsCount} assessments completed within the 60-day window.` : `${submissionsCount} assessment submission(s) recorded within the 60-day window.`
    });
  }
  if (attendancePct !== null) {
    const attStatus = attendanceOrigin === "measured" ? attendancePct < settings.attendanceWarningPct ? "weak" : attendancePct >= Math.min(95, settings.attendanceWarningPct + 12) ? "strong" : "moderate" : (activeDays ?? 0) < settings.activeDaysThreshold ? "weak" : (activeDays ?? 0) >= Math.min(50, settings.activeDaysThreshold * 2) ? "strong" : "moderate";
    indicators.push({
      key: "attendance",
      label: attendanceOrigin === "measured" ? "Recorded Attendance" : "Active Participation (VLE Proxy)",
      value: attendancePct,
      displayValue: attendanceOrigin === "measured" ? `${attendancePct}%` : `${activeDays} / 60 days (${attendancePct}%)`,
      progressPct: clampPct(attendancePct),
      thresholdLabel: attendanceOrigin === "measured" ? `Warning < ${settings.attendanceWarningPct}%` : `Target >= ${settings.activeDaysThreshold} active days`,
      status: attStatus,
      dataOrigin: attendanceOrigin === "measured" ? "measured" : "inferred",
      detail: attendanceOrigin === "measured" ? attStatus === "weak" ? `Recorded attendance (${attendancePct}%) is below your warning threshold of ${settings.attendanceWarningPct}%.` : `Recorded attendance is ${attendancePct}% (warning threshold: ${settings.attendanceWarningPct}%).` : `Direct attendance is not yet recorded; inferred from ${activeDays} active VLE days out of 60 days (threshold: ${settings.activeDaysThreshold} days).`
    });
  } else {
    indicators.push({
      key: "attendance",
      label: "Attendance Performance",
      value: null,
      displayValue: "Not recorded",
      progressPct: 0,
      thresholdLabel: `Warning < ${settings.attendanceWarningPct}%`,
      status: "unmeasured",
      dataOrigin: "measured",
      detail: "Teacher can record direct attendance percentage in the monitoring panel."
    });
  }
  if (totalClicks !== null) {
    const clickTarget = Math.max(1, settings.engagementClicksThreshold);
    const engStatus = totalClicks < clickTarget ? "weak" : totalClicks >= clickTarget * 2.5 ? "strong" : "moderate";
    indicators.push({
      key: "vle_engagement",
      label: "Learning Activity (60-Day Clicks)",
      value: totalClicks,
      displayValue: `${totalClicks.toLocaleString()} clicks`,
      progressPct: clampPct(totalClicks / (clickTarget * 2.5) * 100),
      thresholdLabel: `Minimum >= ${settings.engagementClicksThreshold} clicks`,
      status: engStatus,
      dataOrigin: "measured",
      detail: engStatus === "weak" ? `Total VLE engagement (${totalClicks} clicks across ${materialsViewed ?? 0} materials) is below your ${settings.engagementClicksThreshold}-click threshold.` : engStatus === "strong" ? `High measured platform engagement (${totalClicks.toLocaleString()} clicks across ${materialsViewed ?? 0} distinct materials).` : `Moderate platform engagement (${totalClicks.toLocaleString()} clicks across ${materialsViewed ?? 0} materials).`
    });
  }
  if (recentClicks14d !== null) {
    const recentTarget = Math.max(1, settings.recentClicksThreshold);
    const recentStatus = recentClicks14d < recentTarget ? "weak" : recentClicks14d >= recentTarget * 3 ? "strong" : "moderate";
    indicators.push({
      key: "recent_momentum",
      label: "Recent Engagement (Last 14 Days)",
      value: recentClicks14d,
      displayValue: `${recentClicks14d.toLocaleString()} clicks`,
      progressPct: clampPct(recentClicks14d / (recentTarget * 3) * 100),
      thresholdLabel: `Minimum >= ${settings.recentClicksThreshold} clicks`,
      status: recentStatus,
      dataOrigin: "measured",
      detail: recentStatus === "weak" ? `Low recent activity (${recentClicks14d} clicks in the last 14 days vs. threshold of ${settings.recentClicksThreshold}).` : recentStatus === "strong" ? `Sustained recent study momentum with ${recentClicks14d.toLocaleString()} interactions over the past 14 days.` : `Steady recent activity with ${recentClicks14d.toLocaleString()} interactions in the past 14 days.`
    });
  }
  const weakAreas = indicators.filter((ind) => ind.status === "weak").map((ind) => ({
    key: ind.key,
    label: ind.label,
    detail: ind.detail,
    dataOrigin: ind.dataOrigin
  }));
  if (previousAttempts !== null && previousAttempts > 0) {
    weakAreas.push({
      key: "repeat_attempts",
      label: "Prior Module Attempts",
      detail: `Student has ${previousAttempts} previous attempt(s) recorded for this module, indicating past difficulty.`,
      dataOrigin: "measured"
    });
  }
  const strongAreas = indicators.filter((ind) => ind.status === "strong").map((ind) => ({
    key: ind.key,
    label: ind.label,
    detail: ind.detail,
    dataOrigin: ind.dataOrigin
  }));
  const trendPoints = predictionsAsc.map((p) => {
    const f = p.inputFeatures || {};
    return {
      id: p._id.toString(),
      date: p.createdAt ? new Date(p.createdAt).toISOString() : null,
      riskPct: Math.round(p.probability * 1e3) / 10,
      avgScore: toFiniteNumber(f.avg_score) ?? toFiniteNumber(p.avgScore) ?? 0,
      totalClicks: toFiniteNumber(f.total_clicks) ?? toFiniteNumber(p.totalClicks) ?? 0,
      activeDays: toFiniteNumber(f.active_days) ?? 0,
      codeModule: p.codeModule,
      codePresentation: p.codePresentation,
      source: p.source
    };
  });
  let trendDirection = "insufficient_data";
  let trendSummary = "Only one or zero assessments recorded so far; add follow-up records to track longitudinal change.";
  let riskDeltaPct = null;
  let scoreDelta = null;
  let trendOrigin = "measured";
  if (trendPoints.length >= 2) {
    const prev = trendPoints[trendPoints.length - 2];
    const curr = trendPoints[trendPoints.length - 1];
    riskDeltaPct = Math.round((curr.riskPct - prev.riskPct) * 10) / 10;
    scoreDelta = Math.round((curr.avgScore - prev.avgScore) * 10) / 10;
    if (riskDeltaPct <= -5 || riskDeltaPct < -2 && scoreDelta >= 5) {
      trendDirection = "improving";
      trendSummary = `Academic risk decreased by ${Math.abs(riskDeltaPct).toFixed(1)} percentage points since the previous assessment (score change: ${scoreDelta >= 0 ? "+" : ""}${scoreDelta.toFixed(1)}).`;
    } else if (riskDeltaPct >= 5 || riskDeltaPct > 2 && scoreDelta <= -5) {
      trendDirection = "declining";
      trendSummary = `Academic risk increased by +${riskDeltaPct.toFixed(1)} percentage points since the previous assessment (score change: ${scoreDelta >= 0 ? "+" : ""}${scoreDelta.toFixed(1)}).`;
    } else {
      trendDirection = "stable";
      trendSummary = `Performance remained relatively stable (${riskDeltaPct >= 0 ? "+" : ""}${riskDeltaPct.toFixed(1)} pp risk change since the prior record).`;
    }
  } else if (latest && totalClicks !== null && recentClicks14d !== null && totalClicks > 0) {
    trendOrigin = "inferred";
    const expected14dPace = totalClicks / 60 * 14;
    if (recentClicks14d < expected14dPace * 0.45 && recentClicks14d < settings.recentClicksThreshold) {
      trendDirection = "declining";
      trendSummary = `Inferred from single record: recent 14-day engagement (${recentClicks14d} clicks) dropped sharply compared to the 60-day pace (~${Math.round(expected14dPace)} clicks/14d).`;
    } else if (recentClicks14d > expected14dPace * 1.25 && recentClicks14d >= settings.recentClicksThreshold) {
      trendDirection = "improving";
      trendSummary = `Inferred from single record: recent 14-day engagement (${recentClicks14d} clicks) is trending above the 60-day average pace (~${Math.round(expected14dPace)} clicks/14d).`;
    } else {
      trendDirection = "stable";
      trendSummary = `Single assessment recorded; recent 14-day activity (${recentClicks14d} clicks) aligns with the 60-day pace.`;
    }
  }
  const areasRequiringAttention = [];
  if (riskInfo.category === "high") {
    areasRequiringAttention.push(
      `High academic risk (${riskInfo.probabilityPct}%) exceeds your ${settings.highRiskMin}% high-risk threshold.`
    );
  } else if (riskInfo.category === "medium") {
    areasRequiringAttention.push(
      `Moderate academic risk (${riskInfo.probabilityPct}%) falls inside your ${settings.mediumRiskMin}\u2013${settings.mediumRiskMax}% watch range.`
    );
  }
  if (trendDirection === "declining") {
    areasRequiringAttention.push("Declining performance or engagement momentum detected.");
  }
  if (student.enrollmentStatus === "Probation Review") {
    areasRequiringAttention.push("Student is currently listed under Probation Review standing.");
  }
  for (const w of weakAreas) {
    areasRequiringAttention.push(`${w.label}: ${w.detail}`);
  }
  const overrideMap = new Map(
    (student.recommendationOverrides || []).map((o) => [o.recommendationKey, o])
  );
  const rawSuggestions = [];
  if (avgScore !== null && avgScore < settings.minAssessmentScore) {
    rawSuggestions.push({
      key: "assessment_remediation",
      title: "Schedule targeted assessment review & practice plan",
      category: "assessment",
      priority: avgScore < settings.minAssessmentScore * 0.7 ? "high" : "medium",
      rationale: `Measured average score (${avgScore.toFixed(1)}%) is below the configured ${settings.minAssessmentScore}% threshold.`,
      dataOrigin: "measured"
    });
  }
  if (submissionsCount !== null && submissionsCount < settings.minSubmissionsThreshold) {
    rawSuggestions.push({
      key: "missing_submissions",
      title: "Follow up on missing coursework submissions",
      category: "assessment",
      priority: "high",
      rationale: `Recorded ${submissionsCount} submission(s) in the 60-day period (minimum: ${settings.minSubmissionsThreshold}).`,
      dataOrigin: "measured"
    });
  }
  if (attendanceOrigin === "measured" && attendancePct !== null && attendancePct < settings.attendanceWarningPct || attendanceOrigin === "inferred" && activeDays !== null && activeDays < settings.activeDaysThreshold) {
    rawSuggestions.push({
      key: "attendance_checkin",
      title: "Conduct attendance & participation check-in",
      category: "attendance",
      priority: "high",
      rationale: attendanceOrigin === "measured" ? `Measured attendance (${attendancePct}%) is below the ${settings.attendanceWarningPct}% warning level.` : `Inferred active participation (${activeDays} VLE days) is below the ${settings.activeDaysThreshold}-day threshold.`,
      dataOrigin: attendanceOrigin === "measured" ? "measured" : "inferred"
    });
  }
  if (totalClicks !== null && totalClicks < settings.engagementClicksThreshold || recentClicks14d !== null && recentClicks14d < settings.recentClicksThreshold) {
    rawSuggestions.push({
      key: "engagement_reentry",
      title: "Assign structured weekly VLE study milestones",
      category: "engagement",
      priority: recentClicks14d !== null && recentClicks14d < 10 ? "high" : "medium",
      rationale: `Measured activity (${totalClicks ?? 0} total clicks, ${recentClicks14d ?? 0} in last 14 days) is below configured engagement benchmarks.`,
      dataOrigin: "measured"
    });
  }
  if (previousAttempts !== null && previousAttempts > 0) {
    rawSuggestions.push({
      key: "repeat_attempt_mentoring",
      title: "Pair with peer tutor or faculty mentor for repeat module attempt",
      category: "counseling",
      priority: "medium",
      rationale: `Student has ${previousAttempts} prior attempt(s) in the dataset.`,
      dataOrigin: "measured"
    });
  }
  if (rawSuggestions.length === 0 && riskInfo.category !== "unassessed") {
    rawSuggestions.push({
      key: "maintain_progress",
      title: "Maintain regular bi-weekly check-in and recognize progress",
      category: "study_plan",
      priority: "medium",
      rationale: "Measured assessment and engagement metrics currently meet all configured teacher thresholds.",
      dataOrigin: "measured"
    });
  }
  const suggestedInterventions = rawSuggestions.map((item) => {
    const ov = overrideMap.get(item.key);
    return {
      ...item,
      override: ov ? {
        status: ov.status,
        customAction: ov.customAction || "",
        reason: ov.reason || "",
        updatedByName: ov.updatedByName || "Faculty",
        updatedAt: ov.updatedAt ? new Date(ov.updatedAt).toISOString() : null
      } : null
    };
  });
  return {
    hasPredictionData: Boolean(latest),
    currentRiskPct: riskInfo.probabilityPct,
    riskCategory: riskInfo.category,
    riskCategoryLabel: riskInfo.label,
    modelOriginalPrediction: latest ? {
      probabilityPct: Math.round(latest.probability * 1e3) / 10,
      atRisk: latest.atRisk,
      label: latest.prediction,
      threshold: latest.threshold,
      modelVersion: latest.modelVersion,
      assessedAt: latest.createdAt ? new Date(latest.createdAt).toISOString() : null
    } : null,
    latestModule: latest?.codeModule ?? null,
    latestPresentation: latest?.codePresentation ?? null,
    measuredOverview: {
      avgScore,
      weightedScore,
      submissionsCount,
      attendancePct,
      attendanceOrigin,
      totalClicks,
      activeDays,
      materialsViewed,
      recentClicks14d,
      previousAttempts,
      studiedCredits,
      dateRegistration
    },
    indicators,
    weakAreas,
    strongAreas,
    areasRequiringAttention,
    trend: {
      direction: trendDirection,
      summary: trendSummary,
      riskDeltaPct,
      scoreDelta,
      dataOrigin: trendOrigin,
      points: trendPoints
    },
    suggestedInterventions
  };
}
export {
  analyzeStudentPerformance,
  classifyRisk
};
