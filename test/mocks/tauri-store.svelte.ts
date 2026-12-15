export class RuneStore<T> {
	public state: T;

	public constructor(_id: string, defaults: T) {
		this.state = $state(defaults);
	}

	public async start() {}
}
