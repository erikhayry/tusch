import { Layer } from 'effect';
import { HttpApiBuilder } from 'effect/http-api';
import { TuschApi } from '../api/tusch-api';
import { SettingsApiLive } from './api/settings';
import { NotFoundLive } from './api/not-found';

export const ServerLive = Layer.mergeAll(
	HttpApiBuilder.layer(TuschApi).pipe(Layer.provide(SettingsApiLive)),
	NotFoundLive,
);
