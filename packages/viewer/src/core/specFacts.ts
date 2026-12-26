import type { SpecFacts, ViewerState } from '../contract/viewerState';
import { markStaleChecks } from './stateDerivation';

/** The viewer state with what the host read from the spec's files and from git. */
export function withFacts<State extends Pick<ViewerState, 'verified' | 'converge' | 'planQuestion'>>(state: State, facts: SpecFacts): State {
    return {
        ...state,
        converge: facts.converge,
        planQuestion: facts.planQuestion,
        verified: markStaleChecks(state.verified, new Map(Object.entries(facts.changedSinceCheck ?? {}))),
    };
}
