function toNum(val) {
  if (val === null || val === void 0 || val === "") return null;
  const n = Number(val);
  return Number.isFinite(n) ? n : null;
}

function explainPredictionRisk(inputFeatures, settings, probability) {
  const f = inputFeatures && typeof inputFeatures === "object" ? inputFeatures : {};
  const minScore = settings?.minAssessmentScore ?? 50;
  const minSubs = settings?.minSubmissionsThreshold ?? 1;
  const minClicks = settings?.engagementClicksThreshold ?? 150;
  const minRecentClicks = settings?.recentClicksThreshold ?? 25;
  const minActiveDays = settings?.activeDaysThreshold ?? 12;

  const avgScore = toNum(f.avg_score);
  const nSubmitted = toNum(f.n_submitted);
  const totalClicks = toNum(f.total_clicks);
  const recentClicks = toNum(f.recent_clicks);
  const activeDays = toNum(f.active_days);
  const nMaterials = toNum(f.n_materials);
  const prevAttempts = toNum(f.num_of_prev_attempts);
  const dateReg = toNum(f.date_registration);
  const studiedCredits = toNum(f.studied_credits);

  const riskDrivers = [];
  const protectiveFactors = [];

  if (nSubmitted !== null) {
    if (nSubmitted < minSubs) {
      riskDrivers.push({
        key: "n_submitted",
        label: "Missing Coursework Submissions",
        impact: nSubmitted === 0 ? "high" : "medium",
        value: `${nSubmitted} submitted`,
        benchmark: `Min >= ${minSubs}`,
        reason:
          nSubmitted === 0
            ? "No assessments were submitted in the first 60 days, one of the strongest early-warning signals in OULAD."
            : `Only ${nSubmitted} submission(s) recorded vs. your ${minSubs}-submission threshold.`
      });
    } else if (nSubmitted >= Math.max(2, minSubs + 1)) {
      protectiveFactors.push({
        key: "n_submitted",
        label: "Consistent Coursework Submissions",
        impact: "positive",
        value: `${nSubmitted} submitted`,
        benchmark: `Min >= ${minSubs}`,
        reason: `Completed ${nSubmitted} graded submissions within the 60-day window.`
      });
    }
  }

  if (avgScore !== null) {
    if (avgScore < minScore) {
      riskDrivers.push({
        key: "avg_score",
        label: "Low Assessment Average",
        impact: avgScore < minScore * 0.7 || avgScore === 0 ? "high" : "medium",
        value: `${avgScore.toFixed(1)}%`,
        benchmark: `Target >= ${minScore}%`,
        reason: `Measured average score (${avgScore.toFixed(1)}%) falls below your ${minScore}% minimum benchmark.`
      });
    } else if (avgScore >= Math.min(90, minScore + 20)) {
      protectiveFactors.push({
        key: "avg_score",
        label: "Strong Assessment Performance",
        impact: "positive",
        value: `${avgScore.toFixed(1)}%`,
        benchmark: `Target >= ${minScore}%`,
        reason: `Measured average score (${avgScore.toFixed(1)}%) is well above the ${minScore}% benchmark.`
      });
    }
  }

  if (recentClicks !== null) {
    if (recentClicks < minRecentClicks) {
      riskDrivers.push({
        key: "recent_clicks",
        label: "Low Recent Engagement (Last 14 Days)",
        impact: recentClicks <= 5 ? "high" : "medium",
        value: `${recentClicks} clicks`,
        benchmark: `Min >= ${minRecentClicks}`,
        reason: `Only ${recentClicks} VLE interaction(s) in the last 14 days (threshold: ${minRecentClicks}), signaling disengagement.`
      });
    } else if (recentClicks >= minRecentClicks * 3) {
      protectiveFactors.push({
        key: "recent_clicks",
        label: "Active Recent Momentum",
        impact: "positive",
        value: `${recentClicks} clicks`,
        benchmark: `Min >= ${minRecentClicks}`,
        reason: `Sustained recent study activity (${recentClicks} clicks over the last 14 days).`
      });
    }
  }

  if (totalClicks !== null) {
    if (totalClicks < minClicks) {
      riskDrivers.push({
        key: "total_clicks",
        label: "Low 60-Day VLE Activity",
        impact: totalClicks < minClicks * 0.4 ? "high" : "medium",
        value: `${totalClicks} clicks`,
        benchmark: `Min >= ${minClicks}`,
        reason: `Total 60-day clicks (${totalClicks}${nMaterials !== null ? ` across ${nMaterials} materials` : ""}) are below your ${minClicks}-click threshold.`
      });
    } else if (totalClicks >= minClicks * 2.5) {
      protectiveFactors.push({
        key: "total_clicks",
        label: "High Platform Engagement",
        impact: "positive",
        value: `${totalClicks.toLocaleString()} clicks`,
        benchmark: `Min >= ${minClicks}`,
        reason: `Strong 60-day study activity (${totalClicks.toLocaleString()} clicks${nMaterials !== null ? ` across ${nMaterials} materials` : ""}).`
      });
    }
  }

  if (activeDays !== null) {
    if (activeDays < minActiveDays) {
      riskDrivers.push({
        key: "active_days",
        label: "Infrequent Active Study Days",
        impact: activeDays < Math.max(5, Math.round(minActiveDays * 0.5)) ? "high" : "medium",
        value: `${activeDays} / 60 days`,
        benchmark: `Min >= ${minActiveDays} days`,
        reason: `Logged in on only ${activeDays} distinct day(s) in 60 days (threshold: ${minActiveDays} days).`
      });
    } else if (activeDays >= Math.min(50, minActiveDays * 2)) {
      protectiveFactors.push({
        key: "active_days",
        label: "Regular Study Cadence",
        impact: "positive",
        value: `${activeDays} / 60 days`,
        benchmark: `Min >= ${minActiveDays} days`,
        reason: `Consistent participation across ${activeDays} active days in the 60-day period.`
      });
    }
  }

  if (prevAttempts !== null && prevAttempts > 0) {
    riskDrivers.push({
      key: "num_of_prev_attempts",
      label: "Previous Module Attempt(s)",
      impact: prevAttempts >= 2 ? "high" : "medium",
      value: `${prevAttempts} prior`,
      benchmark: "0 prior attempts",
      reason: `Student has ${prevAttempts} prior attempt(s) on this module, historically associated with elevated risk.`
    });
  }

  if (dateReg !== null && dateReg > 0) {
    riskDrivers.push({
      key: "date_registration",
      label: "Late Course Registration",
      impact: "medium",
      value: `Day +${dateReg}`,
      benchmark: "<= Day 0",
      reason: `Registered ${dateReg} day(s) after module start, reducing early onboarding time.`
    });
  }

  if (studiedCredits !== null && studiedCredits >= 120) {
    riskDrivers.push({
      key: "studied_credits",
      label: "Heavy Concurrent Credit Load",
      impact: "medium",
      value: `${studiedCredits} credits`,
      benchmark: "< 120 credits",
      reason: `Carrying ${studiedCredits} concurrent credits increases academic workload pressure.`
    });
  }

  const impactOrder = { high: 0, medium: 1 };
  riskDrivers.sort((a, b) => (impactOrder[a.impact] ?? 2) - (impactOrder[b.impact] ?? 2));

  const probPct = typeof probability === "number" ? (probability * 100).toFixed(1) : null;
  let summary = "";
  if (riskDrivers.length > 0) {
    const topLabels = riskDrivers
      .slice(0, 3)
      .map((d) => d.label.toLowerCase())
      .join(", ");
    summary = `Primary measured risk signals (${probPct !== null ? `${probPct}% model probability` : "evaluated"}): ${topLabels}.`;
  } else if (protectiveFactors.length > 0) {
    summary = `No measured engagement or assessment inputs fall below your warning thresholds; ${protectiveFactors.length} protective strength(s) observed.`;
  } else {
    summary = "Input features are within standard configured thresholds.";
  }

  return {
    riskDrivers: riskDrivers.slice(0, 5),
    protectiveFactors: protectiveFactors.slice(0, 4),
    summary,
    method: "feature_threshold_analysis"
  };
}

export { explainPredictionRisk };
