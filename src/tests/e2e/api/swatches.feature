Feature: The style swatch script

  `node scripts/style-swatches.mjs` makes one swatch image per preset style through the JSON API.

  @REQ-316-1
  Scenario Outline: A script makes one swatch image per preset style through the JSON API
    Given an empty swatch folder
    When I run the swatch script with "<arguments>" and my OPENAI_API_KEY
    Then <result>

    Examples:
      | arguments                                                                | result                                                       |
      | --text-model text-model --image-model image-model                        | it ends well, with one non-empty swatch per preset style     |
      | --text-model text-model --image-model mock-error:rate-limit --style anime | it fails, saying "rate limit", and writes nothing            |
      | --image-model image-model                                                | it fails, saying "--text-model", and writes nothing          |
      | --text-model text-model                                                  | it fails, saying "--image-model", and writes nothing         |

  @REQ-316-2
  Scenario Outline: The script covers every preset style or only the ones named
    Given <folder>
    When I run the swatch script with "--text-model text-model --image-model image-model <styles>" and my OPENAI_API_KEY
    Then <result>

    Examples:
      | folder                                            | styles                      | result                                                   |
      | an empty swatch folder                            |                             | it ends well, with one non-empty swatch per preset style |
      | a swatch folder with an old swatch for every style | --style anime --style noir | it ends well, with new "anime" and "noir" swatches only  |
      | an empty swatch folder                            | --style nope                | it fails, saying "nope", and writes nothing              |

  @REQ-316-3
  Scenario Outline: A failed style is reported and its file kept
    Given <folder>
    When I run the swatch script with "--text-model text-model --image-model image-model <styles>" and <key>
    Then <result>

    Examples:
      | folder                                       | styles        | key                                         | result                                                     |
      | a swatch folder with an old "anime" swatch   | --style anime | an OPENAI_API_KEY the AI makes no image for | it fails, saying "anime", and keeps the old "anime" swatch |
      | an empty swatch folder                       |               | no OPENAI_API_KEY                           | it fails, saying "OPENAI_API_KEY", and writes nothing      |
