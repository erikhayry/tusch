Feature: Text requests OpenAI's strict mode accepts

  The mock gateway builds the text format like the real one, so a schema strict mode
  rejects fails these requests in E2E too.

  @REQ-349-1
  Scenario Outline: Every text request uses a schema OpenAI's strict mode accepts
    When <request>
    Then <result>

    Examples:
      | request                     | result                                                   |
      | I make a comic from a story | its comic page opens with a title, characters and panels |
