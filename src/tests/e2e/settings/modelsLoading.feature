Feature: Choosing models while they load

  @REQ-1140-1
  Scenario Outline: A model picker waits for the models
    Given a saved key with <saved>, and its models take 2 seconds to load
    When I open Settings
    Then both model pickers say "Loading models…" and don't open
    And when the models have loaded, "Text model" opens to the whole list with every model fully visible

    Examples:
      | saved              |
      | no models chosen   |
      | both models chosen |

  @REQ-1140-2
  Scenario: Focus stays on the picker as the models arrive
    Given a saved key with no models chosen, and its models take 2 seconds to load
    When I move focus to "Text model" with the keyboard before they arrive
    Then focus is still on "Text model" when they have loaded, and Enter opens the list
