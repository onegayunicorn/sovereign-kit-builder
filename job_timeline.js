export function createJobTimeline({ t, byId }) {
  const jobs = [];

  function renderJobs() {
    const timeline = byId('jobTimeline');
    const count = byId('jobCount');
    if (!timeline || !count) return;
    timeline.replaceChildren();
    count.textContent = jobs.length;
    if (!jobs.length) {
      const empty = document.createElement('li');
      empty.className = 'job-empty';
      empty.textContent = t('execution.noJobs');
      timeline.append(empty);
      return;
    }
    jobs.slice(-6).reverse().forEach((job) => {
      const item = document.createElement('li');
      item.className = `job-item ${job.state}`;
      const dot = document.createElement('span');
      dot.className = 'job-dot';
      const copy = document.createElement('span');
      copy.className = 'job-copy';
      const title = document.createElement('strong');
      title.textContent = job.title;
      const detail = document.createElement('small');
      detail.textContent = job.detail;
      copy.append(title, detail);
      item.append(dot, copy);
      timeline.append(item);
    });
  }

  function addJob(title, detail, state = 'running') {
    const job = { id: `${Date.now()}-${Math.random()}`, title, detail, state };
    jobs.push(job);
    renderJobs();
    return job;
  }

  function finishJob(job, state, detail) {
    if (!job) return;
    job.state = state;
    job.detail = detail;
    renderJobs();
  }

  return { renderJobs, addJob, finishJob };
}
