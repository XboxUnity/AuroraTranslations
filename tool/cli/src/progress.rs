use std::time::Instant;

/// How many packs are done between two progress lines.
const PACKS_PER_LINE: usize = 10;

/// Numbered steps with the time passed since the start.
pub struct Progress {
    step: usize,
    steps: usize,
    started: Instant,
}

impl Progress {
    pub fn new(steps: usize) -> Self {
        Self {
            step: 0,
            steps,
            started: Instant::now(),
        }
    }

    pub fn step(&mut self, what: &str) {
        self.step += 1;
        println!(
            "Step {}/{}: {what} ({})",
            self.step,
            self.steps,
            self.elapsed()
        );
    }

    /// Reports every tenth pack and the last one.
    pub fn packs(&self, done: usize, total: usize) {
        if done.is_multiple_of(PACKS_PER_LINE) || done == total {
            println!("  {done} of {total} packs ({})", self.elapsed());
        }
    }

    pub fn elapsed(&self) -> String {
        format!("{:.1} s", self.started.elapsed().as_secs_f32())
    }
}
