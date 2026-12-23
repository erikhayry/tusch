Feature: Blot starts the app

  When the installed app takes a while to start, the "T" drips a drop of ink that turns into Blot,
  who stamps the rest of the word (#835). It never holds the app back.

  @REQ-835-1
  Scenario: Blot stamps the word while the app loads
    When I open the installed app before any of its code has arrived
    Then this happens, after so many seconds:
      | seconds | letters | Blot       |
      | 0.2     | T       | not there  |
      | 0.6     | T       | a drop     |
      | 1       | T       | awake      |
      | 1.6     | TU      | awake      |
      | 2       | TUS     | awake      |
      | 2.3     | TUSC    | awake      |
      | 2.7     | TUSCH   | awake      |
      | 60      | TUSCH   | awake      |

  @REQ-835-2
  Scenario Outline: The app opens in a circle from where Blot is
    When I open the installed app at <address> before any of its code has arrived
    And the code arrives after <seconds> seconds
    Then the app opens in a circle from where Blot is, in under half a second
    And <screen> shows, and the picture is gone

    Examples:
      | address         | seconds | screen      |
      | my library      | 1       | my library  |
      | an unknown page | 5       | "Not found" |

  @REQ-835-3
  Scenario: A quick start shows no animation
    When I open the installed app at my library before any of its code has arrived
    And the code arrives after 0.3 seconds
    Then the picture only fades, in under 0.2 seconds
    And my library shows, and the picture is gone

  @REQ-835-4
  Scenario: With reduced motion the "T" stays still
    Given my phone asks for reduced motion
    When I open the installed app at my library before any of its code has arrived
    Then after 5 seconds I still see only the "T"
    And the code arrives after 5 seconds
    And the app shows at once, with nothing moving
    And my library shows, and the picture is gone

  @REQ-835-5
  Scenario: It plays once for each start
    Given I opened the installed app once
    When I go to its Settings and back to my library
    Then the picture never came back
