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

import * as assert from "node:assert/strict";
import { test } from "node:test";

import * as fc from "fast-check";

import {
	parseArgv,
} from "./cli.js";

test("cli.js", async (t) => {
	const flags = [
		"--help", "-h",
		"--errors-only",
		"--omit=dev",
		"--omit=optional",
		"--omit=peer",
		"--package-manager=npm",
		"--package-manager=yarn",
		"--report-unused",
		"--report-unused=error",
		"--report-unused=warn",
		"--version",
	];

	const arbitrary = {
		/**
		 * @param {object} [options]
		 * @param {string[]} [options.exclude]
		 */
		flag: (options) => {
			const values = options?.exclude
				? flags.filter(v => !options.exclude.includes(v))
				: flags;

			return fc.constantFrom(...values);
		},

		/**
		 * @param {object} options
		 * @param {string[]} options.include
		 */
		flags: (options) => {
			if (!options.exclude) {
				options.exclude = [];
			};
			if (!options.include) {
				options.include = [];
			};

			const max = flags.length - options.include.filter(v => flags.includes(v)).length;
			return fc.record({
				args: fc.uniqueArray(
					arbitrary.flag({ exclude: [...options.exclude, ...options.include] }),
					{ minLength: 0, maxLength: max },
				),
				indices: fc.tuple(
					...options.include.map(() => fc.nat({ max })),
				),
			}).map(({ args, indices }) => {
				indices.sort((a, b) => b - a);
				for (const index in indices) {
					const targetIndex = indices[index] % (args.length + 1);
					const flag = options.include[index];
					args = args.toSpliced(targetIndex, 0, flag);
				}

				return args;
			}).filter((args) =>
				(options.include.includes("-h") && options.include.includes("--help"))
				||
				!(args.includes("-h") && args.includes("--help"))
			).filter((args) =>
				(options.include.includes("--package-manager=npm") && options.include.includes("--package-manager=yarn"))
				||
				!(args.includes("--package-manager=npm") && args.includes("--package-manager=yarn"))
			).filter((args) => {
				const reportUnused = args.filter(arg => arg.startsWith("--report-unused"));
				const included = options.include.filter(arg => arg.startsWith("--report-unused"));
				return reportUnused.length <= Math.max(included.length, 1);
			});
		},
	};

	await t.test("parseArgv", async (t) => {
		const base = ["node", "depreman"];

		await t.test("no flags", () => {
			const argv = [...base];
			const got = parseArgv(argv);
			assert.ok(got.isOk());
			assert.equal(got.value().help, false);
			assert.equal(got.value().everything, true);
			assert.equal(got.value().omitDev, false);
			assert.equal(got.value().omitOptional, false);
			assert.equal(got.value().omitPeer, false);
			assert.equal(got.value().packageManager, "npm");
			assert.equal(got.value().reportUnused, false);
		});

		await t.test("--help", async (t) => {
			await t.test("full flag", () => {
				fc.assert(
					fc.property(
						arbitrary.flags({ include: ["--help"] }),
						(args) => {
							const argv = [...base, ...args];
							const got = parseArgv(argv);
							assert.ok(got.isOk());
							assert.ok(got.value().help);
						},
					),
				);
			});

			await t.test("shorthand", () => {
				fc.assert(
					fc.property(
						arbitrary.flags({ include: ["-h"] }),
						(args) => {
							const argv = [...base, ...args];
							const got = parseArgv(argv);
							assert.ok(got.isOk());
							assert.ok(got.value().help);
						},
					),
				);
			});

			await t.test("both full and shorthand", () => {
				fc.assert(
					fc.property(
						arbitrary.flags({ include: ["--help", "-h"] }),
						(args) => {
							const argv = [...base, ...args];
							const got = parseArgv(argv);
							assert.ok(got.isErr());
							assert.equal(got.error(), "spurious flag(s): -h");
						},
					),
				);
			});
		});

		await t.test("--errors-only", () => {
			fc.assert(
				fc.property(
					arbitrary.flags({ include: ["--errors-only"] }),
					(args) => {
						const argv = [...base, ...args];
						const got = parseArgv(argv);
						assert.ok(got.isOk());
						assert.ok(!got.value().everything);
					},
				),
			);
		});

		await t.test("--omit=dev", () => {
			fc.assert(
				fc.property(
					arbitrary.flags({ include: ["--omit=dev"] }),
					(args) => {
						const argv = [...base, ...args];
						const got = parseArgv(argv);
						assert.ok(got.isOk());
						assert.ok(got.value().omitDev);
					},
				),
			);
		});

		await t.test("--omit=optional", () => {
			fc.assert(
				fc.property(
					arbitrary.flags({ include: ["--omit=optional"] }),
					(args) => {
						const argv = [...base, ...args];
						const got = parseArgv(argv);
						assert.ok(got.isOk());
						assert.ok(got.value().omitOptional);
					},
				),
			);
		});

		await t.test("--omit=peer", () => {
			fc.assert(
				fc.property(
					arbitrary.flags({ include: ["--omit=peer"] }),
					(args) => {
						const argv = [...base, ...args];
						const got = parseArgv(argv);
						assert.ok(got.isOk());
						assert.ok(got.value().omitPeer);
					},
				),
			);
		});

		await t.test("--package-manager", async (t) => {
			await t.test("npm", () => {
				fc.assert(
					fc.property(
						arbitrary.flags({ include: ["--package-manager=npm"] }),
						(args) => {
							const argv = [...base, ...args];
							const got = parseArgv(argv);
							assert.ok(got.isOk());
							assert.equal(got.value().packageManager, "npm");
						},
					),
				);
			});

			await t.test("yarn", () => {
				fc.assert(
					fc.property(
						arbitrary.flags({ include: ["--package-manager=yarn"] }),
						(args) => {
							const argv = [...base, ...args];
							const got = parseArgv(argv);
							assert.ok(got.isOk());
							assert.equal(got.value().packageManager, "yarn");
						},
					),
				);
			});

			await t.test("not present", () => {
				fc.assert(
					fc.property(
						arbitrary.flags({ exclude: ["--package-manager=npm", "--package-manager=yarn"] }),
						(args) => {
							const argv = [...base, ...args];
							const got = parseArgv(argv);
							assert.ok(got.isOk());
							assert.equal(got.value().packageManager, "npm");
						},
					),
				);
			});

			await t.test("unsupported", () => {
				fc.assert(
					fc.property(
						fc.string()
							.filter(name => name !== "npm" && name !== "yarn")
							.chain(name => arbitrary.flags({ include: [`--package-manager=${name}`] })),
						(args) => {
							const argv = [...base, ...args];
							const got = parseArgv(argv);
							assert.ok(got.isErr());
							assert.match(got.error(), /^spurious flag\(s\): --package-manager=.*$/u);
						},
					),
				);
			});

			await t.test("multiple", () => {
				fc.assert(
					fc.property(
						arbitrary.flags({ include: ["--package-manager=npm", "--package-manager=yarn"] }),
						(args) => {
							const argv = [...base, ...args];
							const got = parseArgv(argv);
							assert.ok(got.isErr());
							assert.equal(got.error(), "spurious flag(s): --package-manager=npm");
						},
					),
				);
			});
		});

		await t.test("--report-unused", async (t) => {
			const testCases = {
				"--report-unused": "error",
				"--report-unused=error": "error",
				"--report-unused=warn": "warn",
			};

			for (const [flag, want] of Object.entries(testCases)) {
				await t.test(flag, () => {
					fc.assert(
						fc.property(
							arbitrary.flags({ include: [flag] }),
							(args) => {
								const argv = [...base, ...args];
								const got = parseArgv(argv);
								assert.ok(got.isOk());
								assert.equal(got.value().reportUnused, want);
							},
						),
					);
				});
			}

			await t.test("conflicting values", () => {
				fc.assert(
					fc.property(
						arbitrary.flags({ include: ["--report-unused=error", "--report-unused=warn"] }),
						(args) => {
							const argv = [...base, ...args];
							const got = parseArgv(argv);
							assert.ok(got.isErr());
							assert.equal(got.error(), "spurious flag(s): --report-unused=error");
						},
					),
				);
			});
		});

		await t.test("--version", () => {
			fc.assert(
				fc.property(
					arbitrary.flags({ include: ["--version"] }),
					(args) => {
						const argv = [...base, ...args];
						const got = parseArgv(argv);
						assert.ok(got.isOk());
						assert.ok(got.value().version);
					},
				),
			);
		});

		await t.test("a repeated flag that the CLI does know", () => {
			fc.assert(
				fc.property(
					arbitrary.flag()
						.chain((flag) => fc.tuple(
							fc.constant(flag),
							arbitrary.flags({ include: [flag, flag] }),
						)),
					([flag, args]) => {
						const argv = [...base, ...args];
						const got = parseArgv(argv);
						assert.ok(got.isErr());
						assert.equal(got.error(), `spurious flag(s): ${flag}`);
					},
				),
			);
		});

		await t.test("flags that the CLI does not know", () => {
			fc.assert(
				fc.property(
					fc.array(fc.string(), { minLength: 1 })
						.map(strings => strings.map(string => `--${string}`))
						.filter(strings => strings.every(string => !flags.includes(string)))
						.chain(args => arbitrary.flags({ include: args })),
					(args) => {
						const argv = [...base, ...args];
						const got = parseArgv(argv);
						assert.ok(got.isErr());

						const spurious = args.filter(arg => !flags.includes(arg));
						assert.equal(got.error(), `spurious flag(s): ${spurious.join(", ")}`);
					},
				),
			);
		});

		await t.test("arguments that the CLI does not expect", () => {
			fc.assert(
				fc.property(
					fc.array(fc.string(), { minLength: 1 })
						.filter(strings => strings.every(string => !string.startsWith("-")))
						.chain(args => arbitrary.flags({ include: args })),
					(args) => {
						const argv = [...base, ...args];
						const got = parseArgv(argv);
						assert.ok(got.isErr());

						const spurious = args.filter(arg => !flags.includes(arg));
						assert.equal(got.error(), `spurious argument(s): ${spurious.join(", ")}`);
					},
				),
			);
		});
	});
});
