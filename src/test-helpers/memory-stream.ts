import { Writable } from "node:stream";

/**
 * Writable stream collecting everything written to it in memory, for use in
 * tests.
 *
 * This is a real `Writable` (not only `WritableStreamLike`) so it can be passed
 * to `node:console` `Console`.
 *
 * @internal
 */
export class MemoryStream extends Writable {
	private readonly chunks: string[] = [];

	public constructor() {
		super({ decodeStrings: false });
	}

	public override _write(
		chunk: string | Buffer,
		_encoding: BufferEncoding,
		callback: (error?: Error | null) => void,
	): void {
		this.chunks.push(chunk.toString());
		callback();
	}

	public override toString(): string {
		return this.chunks.join("");
	}
}
