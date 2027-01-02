// Copyright (C) 2025-2026  Eric Cornelissen
//
// This program is free software: you can redistribute it and/or modify
// it under the terms of the GNU Affero General Public License as published
// by the Free Software Foundation, version 3 of the License only.
//
// This program is distributed in the hope that it will be useful,
// but WITHOUT ANY WARRANTY; without even the implied warranty of
// MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
// GNU Affero General Public License for more details.
//
// You should have received a copy of the GNU Affero General Public License
// along with this program.  If not, see <https://www.gnu.org/licenses/>.

import { None, Some } from "./option.js";
import { Err, Ok } from "./result.js";

/**
 * @param {string[]} argv
 * @returns {Result<Config, string>}
 */
export function parseArgv(argv) {
	argv.splice(0, 2); // eslint-disable-line no-magic-numbers
	const [config, remaining] = parse(argv);
	const problem = validate(remaining);
	if (problem.isSome()) {
		return new Err(problem.value());
	}

	return new Ok(config);
}

/**
 * @param {string[]} argv
 * @returns {[Config, string[]]}
 */
function parse(argv) {
	const config = {
		help: removeFromList(argv, "--help") || removeFromList(argv, "-h"),
		everything: !(removeFromList(argv, "--errors-only")),
		omitDev: removeFromList(argv, "--omit=dev"),
		omitOptional: removeFromList(argv, "--omit=optional"),
		omitPeer: removeFromList(argv, "--omit=peer"),
		packageManager: packageManager(argv),
		reportUnused: reportUnused(argv),
		version: removeFromList(argv, "--version"),
	};

	return [config, argv];
}

/**
 * @param {string[]} args
 * @returns {Option<string>}
 */
function validate(args) {
	const flags = args.filter((arg) => arg.startsWith("-"));
	if (flags.length > 0) {
		return new Some(`spurious flag(s): ${flags.join(", ")}`);
	}

	if (args.length > 0) {
		return new Some(`spurious argument(s): ${args.join(", ")}`);
	}

	return None;
}

/**
 * @param {string[]} haystack
 * @param {string} needle
 * @returns {boolean}
 */
function removeFromList(haystack, needle) {
	const index = haystack.indexOf(needle);
	if (index === -1) {
		return false;
	}

	haystack.splice(index, 1);
	return true;
}

/**
 * @param {string[]} argv
 * @returns {string}
 */
function packageManager(argv) {
	if (removeFromList(argv, "--package-manager=yarn")) {
		return "yarn"
	}

	removeFromList(argv, "--package-manager=npm");
	return "npm";
}

/**
 * @param {string[]} argv
 * @returns {"error" | "warn" | false}
 */
function reportUnused(argv) {
	if (removeFromList(argv, "--report-unused=warn")) {
		return "warn";
	}

	if (removeFromList(argv, "--report-unused=error") || removeFromList(argv, "--report-unused")) {
		return "error";
	}

	return false;
}

/**
 * @typedef Config
 * @property {boolean} help
 * @property {boolean} everything
 * @property {boolean} omitDev
 * @property {boolean} omitOptional
 * @property {boolean} omitPeer
 * @property {"npm" | "yarn"} packageManager
 * @property {"error" | "warn" | false} reportUnused
 * @property {boolean} version
 */

/** @import { Option } from "./option.js" */
/** @import { Result } from "./result.js" */
