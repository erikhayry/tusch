import { Layer } from 'effect';
import { HttpApiBuilder } from 'effect/http-api';
import { TuschApi } from '../api/tusch-api';
import { SettingsApiLive } from './api/settings';

export const ServerLive = HttpApiBuilder.layer(TuschApi).pipe(Layer.provide(SettingsApiLive));
