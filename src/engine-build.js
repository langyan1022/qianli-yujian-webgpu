import pkg from '../vendor/three-r188-dev/package.json' with { type: 'json' };

// Dev snapshots share a revision string. Surface the immutable commit in each
// renderer's diagnostics as well so an old iframe or cached build is detectable.
export function threeBuild(revision) {
  return Object.freeze({ revision, version: pkg.version, gitHead: pkg.gitHead });
}
