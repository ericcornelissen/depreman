// Copyright (C) 2024-2026  Eric Cornelissen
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

import * as date from "./date.js";
import { Object } from "./object.js";
import * as semver from "./semver.js";
import { typeOf, types } from "./types.js";

const kExpire = "#expire";
const kIgnore = "#ignore";
const kScope = "#scope";
const kUsed = Symbol.for("#used"); // eslint-disable-line top/no-top-level-side-effects

/**
 * @param {Config} config
 * @param {DeprecatedPackage[]} deprecations
 * @returns {DeprecationVerdict[]}
 */
export function removeIgnored(config, deprecations) {
	const result = [];
	for (const deprecation of deprecations) {
		const kept = [], ignored = [];
		for (const path of deprecation.paths) {
			const ignore = isIgnored(config, path);
			if (ignore) {
				ignored.push({
					path,
					reason: typeOf(ignore) === types.string ? ignore : null,
				});
			} else {
				kept.push({ path });
			}
		}

		result.push({
			name: deprecation.name,
			version: deprecation.version,
			reason: deprecation.reason,
			ignored,
			kept,
		});
	}

	return result;
}

/**
 * @param {Config} config
 * @param {Options} options
 * @param {string[]} path
 * @returns {string[][]}
 */
export function unusedIgnores(config, options={}, path=[]) {
	const unused = [];
	const isUsed = config[kUsed];
	const isOmitted = isScopeOmitted(config, options);
	if (!isUsed && !isOmitted && Object.hasOwn(config, kIgnore)) {
		unused.push(path);
	}

	for (const rule in config) {
		if (rule.startsWith("#")) {
			continue;
		}

		const nestedPath = [...path, rule];
		const nestedUnused = unusedIgnores(config[rule], options, nestedPath);
		unused.push(...nestedUnused);
	}

	return unused;
}

/**
 * @param {Config} config
 * @param {Package[]} path
 * @param {Package} pkg
 * @returns {boolean | string}
 */
function isIgnored(config, path, pkg={}) {
	if (path.length === 0) {
		return getDecision(config, pkg);
	}

	const [current, ...remaining] = path;
	for (const [rule, ruleConfig] of Object.entries(config)) {
		// Match 0-or-more
		if (rule === "*") {
			const reason = isIgnored(config, remaining, current) || isIgnored(ruleConfig, path, current);
			if (reason) {
				return reason;
			}

			continue;
		}

		// Match 1-or-more
		if (rule === "+") {
			const reason = isIgnored(config, remaining, current) || isIgnored(ruleConfig, remaining, current);
			if (reason) {
				return reason;
			}

			continue;
		}

		// Match exact
		const [name, version] = parseRule(rule);
		if (name === current.name && semver.satisfies(current.version, version).value()) {
			const reason = isIgnored(ruleConfig, remaining, current);
			if (reason) {
				return reason;
			}
		}
	}

	return false;
}

/**
 * @param {Config} config
 * @param {Package} pkg
 * @returns {boolean | string}
 */
function getDecision(config, pkg) {
	const decision = parseDecision(config);
	if (decision && isInScope(config, pkg.scope) && !isExpired(config)) {
		return decision;
	}

	return false;
}

/**
 * @param {Config} config
 * @returns {boolean | string}
 */
function parseDecision(config) {
	if (Object.hasOwn(config, kIgnore)) {
		config[kUsed] = true;
		return config[kIgnore];
	}

	if (Object.hasOwn(config["*"], kIgnore)) {
		config["*"][kUsed] = true;
		return config["*"][kIgnore];
	}

	return false;
}

/**
 * @param {Config} config
 * @returns {boolean}
 */
function isExpired(config) {
	const expire = config[kExpire] ?? config["*"]?.[kExpire];
	if (expire !== undefined) {
		const expires = date.parse(expire).value();
		const today = date.today();
		return expires.isBefore(today) || expires.is(today);
	}

	return false;
}

/**
 * @param {Config} config
 * @param {Scope} scope
 * @returns {boolean}
 */
function isInScope(config, scope) {
	const scopes = config[kScope] ?? config["*"]?.[kScope];
	if (scopes === undefined) {
		return true;
	}

	return scopes.includes(scope);
}

/**
 * @param {Config} config
 * @param {Options} options
 * @returns {boolean}
 */
function isScopeOmitted(config, options) {
	const scopes = config[kScope];
	if (scopes === undefined) {
		return false;
	}

	return scopes.some(scope => (
		(scope === "dev" && options.omitDev)
		|| (scope === "optional" && options.omitOptional)
		|| (scope === "peer" && options.omitPeer)
	));
}

/**
 * @param {string} pkg
 * @returns {[string, string]}
 */
function parseRule(pkg) {
	const index = pkg.lastIndexOf("@");
	const name = pkg.slice(0, index);
	const version = pkg.slice(index + 1);
	return [name, version];
}

/**
 * @typedef DeprecationVerdict
 * @property {string} name
 * @property {string} version
 * @property {string} reason
 * @property {{path: string[], reason: boolean | string}} ignored
 * @property {{path: string[]}} kept
 */

/**
 * @typedef Options
 * @property {boolean} omitDev
 * @property {boolean} omitOptional
 * @property {boolean} omitPeer
 */

/** @import { Config, Scope } from "./config.js" */
/** @import { DeprecatedPackage, Package } from "./deprecations.js" */
