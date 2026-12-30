Feature: The generation API

  A script calls the JSON endpoints with its own key and models, as the README describes.

  @REQ-71-1
  Scenario Outline: Generation steps are available as stateless JSON endpoints
    Given a script made a comic through the generation API
    When it posts a valid body to "<endpoint>" with its key and models
    Then it gets 200 and the endpoint's result as JSON

    Examples:
      | endpoint    |
      | comic       |
      | cover-image |
      | panel       |
      | panel-image |

  @REQ-1075-2
  Scenario: The generation API makes a comic without a cover
    When a script posts a valid body to "comic" with its key and models
    Then it gets 200 and a comic with no cover as JSON
    And no image was asked of the AI

  @REQ-71-2
  Scenario Outline: Generation endpoints take the OpenAI key only from the Authorization header
    Given a script made a comic through the generation API
    When it posts a valid body to "<endpoint>" <key>
    Then it gets 401 "provider_auth" as JSON, without the key

    Examples:
      | endpoint    | key                                  |
      | comic       | with no Authorization header         |
      | comic       | with a Basic Authorization header    |
      | comic       | with only a key cookie               |
      | cover-image | with no Authorization header         |
      | cover-image | with a Basic Authorization header    |
      | cover-image | with only a key cookie               |
      | panel       | with no Authorization header         |
      | panel       | with a Basic Authorization header    |
      | panel       | with only a key cookie               |
      | panel-image | with no Authorization header         |
      | panel-image | with a Basic Authorization header    |
      | panel-image | with only a key cookie               |

  @REQ-71-3
  Scenario Outline: Generation endpoint failures are readable JSON
    Given a script made a comic through the generation API
    When it posts <request>
    Then it gets <answer> as JSON, without the key<details>

    Examples:
      | request                                                     | answer                      | details           |
      | a story with "mock-error:auth" to "comic"                   | 401 "provider_auth"         |                   |
      | a story with "mock-error:rate-limit" to "comic"             | 429 "rate_limited"          |                   |
      | a story with "mock-error:upstream" to "comic"               | 502                         |                   |
      | a story with "mock-error:invalid-text" to "comic"           | 502 "invalid_ai_response"   |                   |
      | a cover with the instructions "mock-error:no-image" to "cover-image" | 502 "ai_no_image" |                   |
      | a body with neither url nor story to "comic"                | 400 "invalid_input"         | , with field errors |
      | a story under 20 characters to "comic"                      | 400 "invalid_input"         | , with field errors |
      | a body that is not JSON to "comic"                          | 400 "invalid_input"         |                   |

  @REQ-343-1
  Scenario Outline: The JSON endpoint trims a custom style before checking it
    Given a script made a comic through the generation API
    When it makes a comic with the custom style "<style>", padded with spaces
    Then <result>

    Examples:
      | style                       | result                                                    |
      | 123456789                   | it gets 400 "invalid_input" as JSON, without the key      |
      | Soft watercolour washes     | the new comic's custom style is "Soft watercolour washes" |

  @REQ-358-1
  Scenario Outline: Generation endpoints take the models from request headers
    Given a script made a comic through the generation API
    When it posts a valid body to "<endpoint>" <models>
    Then <result>

    Examples:
      | endpoint    | models                                            | result                                                                 |
      | comic       | with no model headers                             | it gets 400 "invalid_input" as JSON, naming "X-OpenAI-Text-Model"      |
      | comic       | without the text model header                     | it gets 400 "invalid_input" as JSON, naming "X-OpenAI-Text-Model"      |
      | comic       | without the image model header                    | it gets 400 "invalid_input" as JSON, naming "X-OpenAI-Text-Model"      |
      | cover-image | with no model headers                             | it gets 400 "invalid_input" as JSON, naming "X-OpenAI-Text-Model"      |
      | cover-image | without the text model header                     | it gets 400 "invalid_input" as JSON, naming "X-OpenAI-Text-Model"      |
      | cover-image | without the image model header                    | it gets 400 "invalid_input" as JSON, naming "X-OpenAI-Text-Model"      |
      | panel       | with no model headers                             | it gets 400 "invalid_input" as JSON, naming "X-OpenAI-Text-Model"      |
      | panel       | without the text model header                     | it gets 400 "invalid_input" as JSON, naming "X-OpenAI-Text-Model"      |
      | panel       | without the image model header                    | it gets 400 "invalid_input" as JSON, naming "X-OpenAI-Text-Model"      |
      | panel-image | with no model headers                             | it gets 400 "invalid_input" as JSON, naming "X-OpenAI-Text-Model"      |
      | panel-image | without the text model header                     | it gets 400 "invalid_input" as JSON, naming "X-OpenAI-Text-Model"      |
      | panel-image | without the image model header                    | it gets 400 "invalid_input" as JSON, naming "X-OpenAI-Text-Model"      |
      | comic       | with the text model "mock-error:rate-limit"       | it gets 429 "rate_limited" as JSON, without the key                    |
      | cover-image | with the text model "mock-error:rate-limit"       | it gets 429 "rate_limited" as JSON, without the key                    |
      | panel       | with the text model "mock-error:rate-limit"       | it gets 429 "rate_limited" as JSON, without the key                    |
      | panel-image | with the text model "mock-error:rate-limit"       | it gets 429 "rate_limited" as JSON, without the key                    |
      | cover-image | with the image model "mock-error:rate-limit"      | it gets 429 "rate_limited" as JSON, without the key                    |
      | panel-image | with the image model "mock-error:rate-limit"      | it gets 429 "rate_limited" as JSON, without the key                    |
