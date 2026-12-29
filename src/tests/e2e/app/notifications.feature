Feature: Notifications when AI work is done

  @REQ-92-1
  Scenario Outline: An AI action offers an opt-in "Notify me when it's done" switch
    Given my browser can show notifications and hasn't been asked yet
    When I start <action>, and it is still running
    Then the activity card offers "Notify me when it's done", and nothing has asked for permission yet
    When I turn it on
    Then the browser asks once, and the switch stays on and can't be turned off

    Examples:
      | action                                 |
      | making a comic                         |
      | an image for panel 1 of a comic I made |

  @REQ-92-2
  Scenario Outline: A finished AI action in a hidden tab shows one notification
    Given my browser allows notifications
    When <action>
    Then <result>

    Examples:
      | action                                                                      | result                                                                      |
      | I make a comic in a hidden tab                                              | one notification "Comic ready" shows, naming the comic                      |
      | I add an image to panel 1 of a comic I made, in a hidden tab                | one notification "Panel image ready" shows, naming the comic and "Panel 1"  |
      | I add an image to panel 1 of a comic I made, in a hidden tab, and it fails  | one notification "Panel image failed" shows, naming the comic and "Panel 1" |
      | I add an image to panel 1 of a comic I made, in a visible tab               | no notification shows                                                       |
      | I add an image to panel 1 of a comic I made, in a hidden tab, and cancel it | no notification shows                                                       |

  @REQ-92-3
  Scenario Outline: Clicking the notification opens the page the result belongs to
    Given my browser allows notifications
    When <action>
    And I go on to <elsewhere> and then click the notification
    Then the tab is focused and <destination> opens

    Examples:
      | action                                                       | elsewhere      | destination        |
      | I add an image to panel 1 of a comic I made, in a hidden tab | its comic page | its panel 1's page |

  @REQ-92-4
  Scenario Outline: Denied or missing notifications change nothing else
    Given <browser>
    When I start <action> of a comic I made, and it is still running
    Then the activity card shows <shows>, and nothing has asked for permission

    Examples:
      | browser                              | action               | shows                                                     |
      | my browser has blocked notifications | an image for panel 1 | "Notifications are blocked in your browser" and no switch |
      | my browser can't show notifications  | an image for panel 1 | neither a switch nor a note                               |

  @REQ-1080-5
  Scenario Outline: A cover finished in a hidden tab shows one notification
    Given my browser allows notifications
    When I redraw the cover of a comic I made, in a hidden tab<and>
    Then one notification "<title>" shows, naming the comic

    Examples:
      | and              | title        |
      |                  | Cover ready  |
      | , and it fails   | Cover failed |
